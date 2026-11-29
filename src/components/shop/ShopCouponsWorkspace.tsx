import {
  Check,
  Clock,
  Copy,
  Layers,
  Pause,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  TicketPercent,
  Trash2,
  X,
} from "lucide-react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import couponHeroImg from "../../assets/images/coupon_studio_hero_ticket_1795856211987.jpg";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import { getShopCategoryLabel, getShopProductImage } from "../../lib/shopMedia";
import type { ShopCouponRecord, ShopCouponsManagementResponse } from "../../types/lottery";
import { formatTaka } from "../LotteryVisuals";
import { useToast } from "../ToastProvider";

interface ShopCouponsWorkspaceProps {
  mode: "admin" | "agent";
  currencySymbol?: string;
  onChanged?: () => void;
}

const DURATION_PRESETS: Array<{ label: string; hours: number | null }> = [
  { label: "6 Hours", hours: 6 },
  { label: "12 Hours", hours: 12 },
  { label: "24 Hours", hours: 24 },
  { label: "3 Days", hours: 72 },
  { label: "7 Days", hours: 168 },
  { label: "30 Days", hours: 720 },
  { label: "No Expiry", hours: null },
];

const MIN_ORDER_PRESETS = [0, 300, 500, 1000, 2000];

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function fromDatetimeLocalValue(val: string): string | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return null;
  return new Date(ms).toISOString();
}

export function formatCouponTimeRemaining(expiresAt?: string | null, nowMs = Date.now()): string {
  if (!expiresAt) return "No expiry";
  const endMs = Date.parse(expiresAt);
  if (!Number.isFinite(endMs)) return "No expiry";
  const diff = endMs - nowMs;
  if (diff <= 0) return "Expired";
  const totalMinutes = Math.floor(diff / 60000);
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h left`;
  if (hours > 0) return `${hours}h ${mins}m left`;
  return `${Math.max(1, mins)}m left`;
}

function getLifecycleStatus(
  c: ShopCouponRecord,
  nowMs = Date.now()
): "active" | "scheduled" | "expired" | "paused" | "limit_reached" {
  if (!c.isActive || c.discountValue <= 0) return "paused";
  if (c.startsAt && Date.parse(c.startsAt) > nowMs) return "scheduled";
  if (c.expiresAt && Date.parse(c.expiresAt) <= nowMs) return "expired";
  if (typeof c.usageLimit === "number" && c.usageLimit > 0 && c.usedCount >= c.usageLimit) {
    return "limit_reached";
  }
  return "active";
}

function generateRandomCouponCode(prefix: string): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let suffix = "";
  for (let i = 0; i < 5; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `${prefix}${suffix}`;
}

export const ShopCouponsWorkspace: React.FC<ShopCouponsWorkspaceProps> = ({
  mode,
  currencySymbol = "৳",
  onChanged,
}) => {
  const { showToast } = useToast();
  const endpointBase = mode === "admin" ? "/api/admin/shop/coupons" : "/api/agent/shop/coupons";

  const [data, setData] = useState<ShopCouponsManagementResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Create / Edit Form state
  const [editingCoupon, setEditingCoupon] = useState<ShopCouponRecord | null>(null);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("15");
  const [maxDiscount, setMaxDiscount] = useState("");
  const [minOrderAmount, setMinOrderAmount] = useState("500");
  const [appliesToAllProducts, setAppliesToAllProducts] = useState(false);
  const [selectedProductIds, setSelectedProductIds] = useState<string[]>([]);
  const [productSearch, setProductSearch] = useState("");
  const [startsAtInput, setStartsAtInput] = useState("");
  const [expiresAtInput, setExpiresAtInput] = useState(() =>
    toDatetimeLocalValue(new Date(Date.now() + 72 * 3600 * 1000).toISOString())
  );
  const [activeDurationPreset, setActiveDurationPreset] = useState<number | null>(72);
  const [usageLimit, setUsageLimit] = useState("");
  const [isActive, setIsActive] = useState(true);

  // List filters
  const [statusFilter, setStatusFilter] = useState<
    "all" | "active" | "scheduled" | "expired" | "paused"
  >("all");
  const [listSearch, setListSearch] = useState("");

  const sym = data?.currencySymbol || currencySymbol || "৳";

  const loadCoupons = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiRequest<ShopCouponsManagementResponse>(endpointBase);
        setData(res);
      } catch (err: unknown) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : "Could not load coupons.", "error");
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [endpointBase, showToast]
  );

  useEffect(() => {
    void loadCoupons(false);
  }, [loadCoupons]);

  useRealtimeEvents(["shop:catalog_updated", "ws:reconnected"], () => {
    void loadCoupons(true);
  });

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const products = useMemo(() => data?.products || [], [data?.products]);
  const productById = useMemo(() => {
    const map = new Map<string, ShopCouponsManagementResponse["products"][number]>();
    products.forEach((p) => map.set(p.id, p));
    return map;
  }, [products]);

  const filteredSelectorProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.title.toLowerCase().includes(q) ||
        (p.category && getShopCategoryLabel(p.category).toLowerCase().includes(q)) ||
        (p.submittedByUsername && p.submittedByUsername.toLowerCase().includes(q))
    );
  }, [productSearch, products]);

  const resetForm = () => {
    setEditingCoupon(null);
    setCode("");
    setTitle("");
    setDiscountType("percent");
    setDiscountValue("15");
    setMaxDiscount("");
    setMinOrderAmount("500");
    setAppliesToAllProducts(false);
    setSelectedProductIds([]);
    setProductSearch("");
    setStartsAtInput("");
    setExpiresAtInput(toDatetimeLocalValue(new Date(Date.now() + 72 * 3600 * 1000).toISOString()));
    setActiveDurationPreset(72);
    setUsageLimit("");
    setIsActive(true);
  };

  const applyDurationPreset = (hours: number | null) => {
    setActiveDurationPreset(hours);
    if (hours === null) {
      setExpiresAtInput("");
      return;
    }
    const baseMs = startsAtInput ? Date.parse(startsAtInput) || Date.now() : Date.now();
    setExpiresAtInput(toDatetimeLocalValue(new Date(baseMs + hours * 3600 * 1000).toISOString()));
  };

  const startEdit = (coupon: ShopCouponRecord) => {
    setEditingCoupon(coupon);
    setCode(coupon.code);
    setTitle(coupon.title || "");
    setDiscountType(coupon.discountType);
    setDiscountValue(String(coupon.discountValue));
    setMaxDiscount(coupon.maxDiscount ? String(coupon.maxDiscount) : "");
    setMinOrderAmount(coupon.minOrderAmount > 0 ? String(coupon.minOrderAmount) : "0");
    setAppliesToAllProducts(Boolean(coupon.appliesToAllProducts));
    setSelectedProductIds(coupon.applicableProductIds || []);
    setStartsAtInput(toDatetimeLocalValue(coupon.startsAt));
    setExpiresAtInput(toDatetimeLocalValue(coupon.expiresAt));
    setActiveDurationPreset(null);
    setUsageLimit(coupon.usageLimit ? String(coupon.usageLimit) : "");
    setIsActive(Boolean(coupon.isActive));
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const toggleProductSelection = (productId: string) => {
    setSelectedProductIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanCode = code
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9_-]/g, "");
    if (cleanCode.length < 3) {
      showToast("Coupon code must be at least 3 characters.", "error");
      return;
    }
    const val = Number(discountValue);
    if (!Number.isFinite(val) || val <= 0) {
      showToast("Enter a valid discount value greater than 0.", "error");
      return;
    }
    if (!appliesToAllProducts && selectedProductIds.length === 0) {
      showToast("Select at least one specific product or choose All Store Products.", "error");
      return;
    }

    const payload = {
      code: cleanCode,
      title: title.trim() || null,
      discountType,
      discountValue: val,
      maxDiscount:
        discountType === "percent" && maxDiscount.trim() ? Number(maxDiscount) : null,
      minOrderAmount: minOrderAmount.trim() ? Math.max(0, Number(minOrderAmount)) : 0,
      appliesToAllProducts,
      applicableProductIds: appliesToAllProducts ? [] : selectedProductIds,
      startsAt: fromDatetimeLocalValue(startsAtInput),
      expiresAt: fromDatetimeLocalValue(expiresAtInput),
      usageLimit: usageLimit.trim() ? Math.max(1, Math.floor(Number(usageLimit))) : null,
      isActive,
    };

    setSubmitting(true);
    try {
      if (editingCoupon) {
        const res = await apiRequest<{ message: string }>(
          `${endpointBase}/${encodeURIComponent(editingCoupon.id)}`,
          { method: "PUT", body: payload }
        );
        showToast(res.message, "success");
      } else {
        const res = await apiRequest<{ message: string }>(endpointBase, {
          method: "POST",
          body: payload,
        });
        showToast(res.message, "success");
      }
      resetForm();
      await loadCoupons(true);
      onChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not save coupon.", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleToggleActive = async (coupon: ShopCouponRecord) => {
    setBusyId(coupon.id);
    try {
      const res = await apiRequest<{ message: string }>(
        `${endpointBase}/${encodeURIComponent(coupon.id)}`,
        {
          method: "PUT",
          body: { isActive: !coupon.isActive },
        }
      );
      showToast(res.message, "success");
      await loadCoupons(true);
      onChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not update coupon status.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleDelete = async (couponId: string) => {
    setBusyId(couponId);
    try {
      const res = await apiRequest<{ message: string }>(
        `${endpointBase}/${encodeURIComponent(couponId)}`,
        { method: "DELETE" }
      );
      showToast(res.message, "info");
      setConfirmDeleteId(null);
      if (editingCoupon?.id === couponId) resetForm();
      await loadCoupons(true);
      onChanged?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not delete coupon.", "error");
    } finally {
      setBusyId(null);
    }
  };

  const handleCopyCode = async (couponCode: string) => {
    try {
      await navigator.clipboard.writeText(couponCode);
      setCopiedCode(couponCode);
      showToast(`Copied "${couponCode}"`, "success");
      window.setTimeout(() => setCopiedCode(null), 1800);
    } catch {
      showToast("Could not copy coupon code.", "error");
    }
  };

  const filteredCoupons = useMemo(() => {
    const list = data?.coupons || [];
    const q = listSearch.trim().toLowerCase();
    return list.filter((c) => {
      const st = getLifecycleStatus(c, nowMs);
      if (statusFilter === "active" && st !== "active") return false;
      if (statusFilter === "scheduled" && st !== "scheduled") return false;
      if (statusFilter === "expired" && st !== "expired" && st !== "limit_reached") return false;
      if (statusFilter === "paused" && st !== "paused") return false;
      if (!q) return true;
      const productNames = (c.applicableProductIds || [])
        .map((id) => productById.get(id)?.title || "")
        .join(" ")
        .toLowerCase();
      return (
        c.code.toLowerCase().includes(q) ||
        (c.title || "").toLowerCase().includes(q) ||
        (c.createdByUsername || "").toLowerCase().includes(q) ||
        productNames.includes(q)
      );
    });
  }, [data?.coupons, listSearch, nowMs, productById, statusFilter]);

  const summary = data?.summary || {
    totalCoupons: 0,
    activeCoupons: 0,
    expiredCoupons: 0,
    scheduledCoupons: 0,
    totalRedemptions: 0,
  };

  return (
    <div className="rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#050821] via-[#070B2A] to-[#04071D] p-2.5 sm:p-5 lg:p-6 border border-indigo-500/25 shadow-[0_24px_64px_rgba(3,5,24,0.65)] space-y-4 sm:space-y-5">
      {/* Cosmic Coupon Studio Hero */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl bg-gradient-to-br from-[#0A0F3D] via-[#131352] to-[#1E1159] text-white border border-cyan-400/40 shadow-[0_0_36px_rgba(56,189,248,0.18)] p-3.5 sm:p-6 lg:p-7">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 -right-16 w-72 h-72 rounded-full bg-violet-500/25 blur-3xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -left-16 w-64 h-64 rounded-full bg-amber-400/15 blur-3xl"
        />

        <div className="relative z-10 space-y-3.5 sm:space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-200">
            <span className="inline-flex items-center gap-1.5 font-extrabold uppercase tracking-wider text-amber-300">
              <TicketPercent className="w-4 h-4 text-[#FACC15] shrink-0" />
              {mode === "admin" ? "Admin Coupon Center" : "Agent Coupon Desk"}
            </span>
            <span className="text-[11px] font-semibold text-emerald-300">
              Live Cart &amp; Checkout Validation
            </span>
          </div>

          <div className="flex items-start justify-between gap-3 sm:gap-6">
            <div className="min-w-0 flex-1 space-y-1.5 sm:space-y-2.5">
              <h2 className="text-[22px] sm:text-3xl lg:text-[34px] font-black tracking-tight leading-[1.12] text-white">
                Shop Coupon{" "}
                <span className="text-[#FACC15] drop-shadow-[0_2px_12px_rgba(250,204,21,0.3)] block sm:inline">
                  &amp; Promo Studio
                </span>
              </h2>
              <p className="text-[11.5px] sm:text-sm text-indigo-100/85 max-w-2xl leading-relaxed">
                Create time-bound discount coupons, configure minimum purchase thresholds, and
                assign offers to specific products or the entire storefront. Active offers appear
                automatically on targeted product cards and validate in real time at checkout.
              </p>
            </div>

            <div className="shrink-0">
              <div className="relative w-24 h-24 sm:w-36 sm:h-36 lg:w-40 lg:h-40 rounded-2xl sm:rounded-3xl overflow-hidden border border-amber-300/35 bg-[#090D2E] shadow-[0_0_36px_rgba(124,58,237,0.45)] flex items-center justify-center">
                <img
                  src={couponHeroImg}
                  alt="Shop Coupon Studio emblem"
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
              onClick={() => {
                resetForm();
                const el = document.getElementById("coupon-builder-form");
                el?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="min-h-[44px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 shadow-[0_8px_24px_rgba(250,204,21,0.34)] transition-all"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>{editingCoupon ? "New Coupon" : "Create Coupon"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusFilter("active");
                const el = document.getElementById("coupon-directory-panel");
                el?.scrollIntoView({ behavior: "smooth", block: "start" });
              }}
              className="min-h-[44px] px-4 sm:px-5 rounded-full bg-gradient-to-r from-[#1A256E] to-[#263696] hover:from-[#21308A] hover:to-[#3045B8] border border-indigo-400/45 text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0 transition-all"
            >
              <Layers className="w-4 h-4 text-sky-200 shrink-0" />
              <span>Live Offers ({summary.activeCoupons})</span>
            </button>

            <button
              type="button"
              onClick={() => void loadCoupons(false)}
              disabled={loading}
              className="min-h-[44px] px-4 rounded-full bg-[#0D1E63] hover:bg-[#162C85] border border-blue-400/45 text-xs sm:text-sm font-bold text-sky-100 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 text-sky-300 ${loading ? "animate-spin" : ""}`} />
              <span>Sync Live</span>
            </button>
          </div>
        </div>
      </section>

      {/* Cosmic 4-Card KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3.5">
        <button
          type="button"
          onClick={() => setStatusFilter("active")}
          className="rounded-2xl bg-gradient-to-br from-[#054450] via-[#042B3A] to-[#06182D] border border-emerald-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(16,185,129,0.22)] hover:border-emerald-300/75 transition-all cursor-pointer"
        >
          <p className="text-[11px] sm:text-xs font-bold text-emerald-200">Active Live</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-emerald-300 tabular-nums leading-none">
            {summary.activeCoupons}
          </p>
          <p className="mt-1.5 text-[10.5px] sm:text-xs text-emerald-100/75">
            Running on storefront
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("all")}
          className="rounded-2xl bg-gradient-to-br from-[#231068] via-[#15124F] to-[#0D103D] border border-violet-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(76,29,149,0.28)] hover:border-violet-300/75 transition-all cursor-pointer"
        >
          <p className="text-[11px] sm:text-xs font-bold text-indigo-100">Total Coupons</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-white tabular-nums leading-none">
            {summary.totalCoupons}
          </p>
          <p className="mt-1.5 text-[10.5px] sm:text-xs text-indigo-200/75">
            Configured promos
          </p>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("scheduled")}
          className="rounded-2xl bg-gradient-to-br from-[#0B2373] via-[#091952] to-[#07113A] border border-sky-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(14,116,144,0.24)] hover:border-cyan-300/75 transition-all cursor-pointer"
        >
          <p className="text-[11px] sm:text-xs font-bold text-sky-200">Scheduled / Expired</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-cyan-200 tabular-nums leading-none">
            {summary.scheduledCoupons} / {summary.expiredCoupons}
          </p>
          <p className="mt-1.5 text-[10.5px] sm:text-xs text-sky-100/75">
            Timed promo windows
          </p>
        </button>

        <div className="rounded-2xl bg-gradient-to-br from-[#400B68] via-[#270A4D] to-[#130936] border border-fuchsia-400/45 p-3 sm:p-4 text-left shadow-[0_8px_24px_rgba(162,28,175,0.24)]">
          <p className="text-[11px] sm:text-xs font-bold text-amber-200">Total Redemptions</p>
          <p className="mt-1.5 font-mono text-2xl sm:text-3xl font-black text-[#FACC15] tabular-nums leading-none">
            {summary.totalRedemptions}
          </p>
          <p className="mt-1.5 text-[10.5px] sm:text-xs text-fuchsia-100/75">
            Verified checkouts
          </p>
        </div>
      </section>

      {/* Main Split Grid: Builder Left, Directory Right */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* Create / Edit Coupon Form */}
        <form
          id="coupon-builder-form"
          onSubmit={handleSubmit}
          className="xl:col-span-5 rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-gradient-to-b from-[#0D1342] to-[#080C2D] p-3.5 sm:p-6 shadow-[0_18px_44px_rgba(4,7,32,0.55)] text-slate-100 space-y-4 sm:space-y-5"
        >
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-indigo-400/20">
            <div>
              <h3 className="text-base font-extrabold text-white tracking-tight">
                {editingCoupon ? `Edit Coupon: ${editingCoupon.code}` : "Create New Coupon"}
              </h3>
              <p className="text-xs text-indigo-100/75 mt-0.5 leading-relaxed">
                Configure discount, minimum spend, active window, and target products.
              </p>
            </div>
            {editingCoupon && (
              <button
                type="button"
                onClick={resetForm}
                className="min-h-[36px] px-3 rounded-xl border border-indigo-400/35 bg-indigo-950/70 hover:bg-indigo-900/70 text-xs font-bold text-indigo-100 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <X className="w-3.5 h-3.5" />
                Cancel
              </button>
            )}
          </div>

          {/* Code + Label */}
          <div className="space-y-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-bold text-indigo-100">Coupon Code *</label>
                <button
                  type="button"
                  onClick={() =>
                    setCode(generateRandomCouponCode(mode === "admin" ? "PROMO" : "DEAL"))
                  }
                  className="text-[11px] font-bold text-[#FACC15] hover:text-amber-300 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  Generate Code
                </button>
              </div>
              <input
                type="text"
                required
                maxLength={24}
                value={code}
                onChange={(e) =>
                  setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, ""))
                }
                placeholder="e.g. FLASH20 or EID100"
                className="w-full min-h-[44px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-sm font-mono font-bold uppercase tracking-wider text-[#FACC15] placeholder:text-slate-400 focus:border-[#FACC15] focus:ring-2 focus:ring-amber-400/20 focus:outline-none transition-all"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-indigo-100">
                Offer Headline (Optional)
              </label>
              <input
                type="text"
                maxLength={90}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Weekend Special Discount"
                className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3.5 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none transition-all"
              />
            </div>
          </div>

          {/* Discount Configuration */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-indigo-400/20">
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-indigo-100">Discount Type</label>
              <select
                value={discountType}
                onChange={(e) =>
                  setDiscountType(e.target.value === "fixed" ? "fixed" : "percent")
                }
                className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-xs font-semibold text-white focus:border-[#FACC15] focus:outline-none"
              >
                <option value="percent" className="bg-[#080C2D]">
                  Percentage (% OFF)
                </option>
                <option value="fixed" className="bg-[#080C2D]">
                  Fixed Taka ({sym} OFF)
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-bold text-indigo-100">
                Discount Value ({discountType === "percent" ? "% max 90" : sym}) *
              </label>
              <input
                type="number"
                required
                min={1}
                max={discountType === "percent" ? 90 : undefined}
                step="any"
                value={discountValue}
                onChange={(e) => setDiscountValue(e.target.value)}
                placeholder={discountType === "percent" ? "15" : "100"}
                className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm font-mono font-bold tabular-nums text-emerald-300 placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          </div>

          {discountType === "percent" && (
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-indigo-100">
                Max Discount Cap ({sym}, Optional)
              </label>
              <input
                type="number"
                min={0}
                step="any"
                value={maxDiscount}
                onChange={(e) => setMaxDiscount(e.target.value)}
                placeholder="Leave blank for no cap"
                className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-xs font-mono tabular-nums text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
              />
            </div>
          )}

          {/* Minimum Purchase Amount */}
          <div className="space-y-2 pt-2 border-t border-indigo-400/20">
            <label className="text-xs font-bold text-indigo-100 block">
              Minimum Purchase Amount ({sym})
            </label>
            <input
              type="number"
              min={0}
              step="any"
              value={minOrderAmount}
              onChange={(e) => setMinOrderAmount(e.target.value)}
              placeholder="0 (No minimum)"
              className="w-full min-h-[42px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-sm font-mono font-semibold tabular-nums text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
            />
            <div className="flex flex-wrap gap-1.5">
              {MIN_ORDER_PRESETS.map((amt) => {
                const isSelected = Number(minOrderAmount || 0) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => setMinOrderAmount(String(amt))}
                    className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      isSelected
                        ? "border-amber-300 bg-[#FACC15] text-slate-950"
                        : "border-indigo-400/25 bg-[#10184D]/80 text-indigo-100 hover:border-cyan-400/50"
                    }`}
                  >
                    {amt === 0 ? "No Minimum" : formatTaka(amt, sym)}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Time / Validity Schedule */}
          <div className="space-y-2.5 pt-2 border-t border-indigo-400/20">
            <div className="flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-[#FACC15]" />
              <label className="text-xs font-bold text-indigo-100">
                Active Duration &amp; Expiry Schedule
              </label>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {DURATION_PRESETS.map((preset) => {
                const active = activeDurationPreset === preset.hours;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyDurationPreset(preset.hours)}
                    className={`min-h-[32px] px-2.5 rounded-lg border text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                      active
                        ? "border-emerald-400 bg-emerald-500/25 text-emerald-200"
                        : "border-indigo-400/25 bg-[#10184D]/80 text-indigo-100 hover:border-cyan-400/50"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-indigo-200">
                  Starts At (Optional)
                </label>
                <input
                  type="datetime-local"
                  value={startsAtInput}
                  onChange={(e) => setStartsAtInput(e.target.value)}
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#050922] px-2.5 text-xs text-white focus:border-[#FACC15] focus:outline-none [color-scheme:dark]"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-indigo-200">
                  Active Until (Expires At)
                </label>
                <input
                  type="datetime-local"
                  value={expiresAtInput}
                  onChange={(e) => {
                    setExpiresAtInput(e.target.value);
                    setActiveDurationPreset(null);
                  }}
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#050922] px-2.5 text-xs text-white focus:border-[#FACC15] focus:outline-none [color-scheme:dark]"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
              <div className="space-y-1">
                <label className="text-[11px] font-semibold text-indigo-200">
                  Usage Limit (Optional)
                </label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={usageLimit}
                  onChange={(e) => setUsageLimit(e.target.value)}
                  placeholder="Unlimited"
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/30 bg-[#050922] px-3 text-xs font-mono tabular-nums text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                />
              </div>
              <label className="min-h-[40px] px-3 rounded-xl border border-indigo-400/30 bg-[#050922] flex items-center justify-between gap-2 text-xs font-bold text-indigo-100 cursor-pointer">
                <span>Coupon Enabled</span>
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="rounded border-indigo-400/40 bg-[#050922] text-[#FACC15]"
                />
              </label>
            </div>
          </div>

          {/* Product Targeting */}
          <div className="space-y-2.5 pt-2 border-t border-indigo-400/20">
            <label className="text-xs font-bold text-indigo-100 block">
              Applicable Products — Choose where this coupon works
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setAppliesToAllProducts(false)}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  !appliesToAllProducts
                    ? "border-cyan-300/75 bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-[0_6px_18px_rgba(59,130,246,0.3)]"
                    : "border-indigo-400/25 bg-[#10184D]/80 text-indigo-200 hover:text-white"
                }`}
              >
                Specific ({selectedProductIds.length})
              </button>
              <button
                type="button"
                onClick={() => setAppliesToAllProducts(true)}
                className={`min-h-[42px] rounded-xl border px-3 text-xs font-bold whitespace-nowrap cursor-pointer transition-colors ${
                  appliesToAllProducts
                    ? "border-cyan-300/75 bg-gradient-to-r from-indigo-500 to-blue-600 text-white shadow-[0_6px_18px_rgba(59,130,246,0.3)]"
                    : "border-indigo-400/25 bg-[#10184D]/80 text-indigo-200 hover:text-white"
                }`}
              >
                All Store Products
              </button>
            </div>

            {!appliesToAllProducts && (
              <div className="rounded-2xl border border-indigo-400/30 bg-[#050922] p-3 space-y-2.5">
                <div className="flex items-center gap-1.5">
                  <div className="relative flex-1 min-w-0">
                    <Search className="w-3.5 h-3.5 text-indigo-300 absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                      placeholder="Search product by name..."
                      className="w-full min-h-[36px] rounded-lg border border-indigo-400/25 bg-[#080C2D] pl-8 pr-2.5 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds(products.map((p) => p.id))}
                    className="min-h-[36px] px-2.5 rounded-lg border border-indigo-400/30 bg-[#10184D] hover:bg-[#19256E] text-[11px] font-bold text-indigo-100 cursor-pointer whitespace-nowrap"
                  >
                    All
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedProductIds([])}
                    className="min-h-[36px] px-2.5 rounded-lg border border-indigo-400/30 bg-[#10184D] hover:bg-[#19256E] text-[11px] font-bold text-indigo-100 cursor-pointer whitespace-nowrap"
                  >
                    Clear
                  </button>
                </div>

                <div className="max-h-56 overflow-y-auto space-y-1.5 pr-0.5">
                  {filteredSelectorProducts.length === 0 ? (
                    <p className="text-xs text-indigo-200/75 text-center py-4">
                      No matching products found.
                    </p>
                  ) : (
                    filteredSelectorProducts.map((p) => {
                      const checked = selectedProductIds.includes(p.id);
                      return (
                        <label
                          key={p.id}
                          className={`flex items-center gap-2.5 p-2 rounded-xl border cursor-pointer transition-colors ${
                            checked
                              ? "border-emerald-400/60 bg-emerald-950/50"
                              : "border-indigo-400/20 bg-[#080C2D] hover:border-indigo-400/45"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleProductSelection(p.id)}
                            className="rounded border-indigo-400/40 bg-[#050922] text-emerald-400 shrink-0"
                          />
                          <img
                            src={getShopProductImage({
                              id: p.id,
                              kind: "product",
                              category: p.category,
                              imageKey: p.imageKey,
                              customImageUrl: p.customImageUrl,
                              spinsGranted: 0,
                            })}
                            alt={p.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-lg object-cover border border-indigo-400/30 bg-[#0B113B] shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-xs font-bold text-white truncate">{p.title}</p>
                            <p className="text-[11px] text-indigo-200/80 font-mono tabular-nums">
                              {formatTaka(p.price, sym)}
                              {p.category ? ` · ${getShopCategoryLabel(p.category)}` : ""}
                            </p>
                          </div>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] rounded-2xl bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer transition-all shadow-[0_10px_28px_rgba(250,204,21,0.34)] disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {submitting
              ? "Saving Coupon..."
              : editingCoupon
              ? "Update Coupon Settings"
              : "Publish Coupon Code"}
          </button>
        </form>

        {/* Live Coupons Directory */}
        <div
          id="coupon-directory-panel"
          className="xl:col-span-7 rounded-2xl sm:rounded-3xl border border-indigo-400/35 bg-[#060926] overflow-hidden shadow-[0_18px_44px_rgba(4,7,32,0.45)]"
        >
          <div className="p-3.5 sm:p-5 border-b border-indigo-400/20 bg-gradient-to-r from-[#0C1240] via-[#131756] to-[#1A1250] text-white space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h3 className="text-sm sm:text-base font-extrabold text-white flex items-center gap-2">
                <TicketPercent className="w-4 h-4 text-[#FACC15] shrink-0" />
                <span>Configured Coupons ({filteredCoupons.length})</span>
              </h3>
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-indigo-300 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={listSearch}
                  onChange={(e) => setListSearch(e.target.value)}
                  placeholder="Search code or product..."
                  className="w-full min-h-[40px] rounded-xl border border-indigo-400/35 bg-[#050922] pl-8 pr-3 text-xs text-white placeholder:text-slate-400 focus:border-[#FACC15] focus:outline-none"
                />
              </div>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:flex-wrap sm:overflow-visible [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "active", label: "Active" },
                  { id: "scheduled", label: "Scheduled" },
                  { id: "expired", label: "Expired" },
                  { id: "paused", label: "Paused" },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStatusFilter(f.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    statusFilter === f.id
                      ? "bg-[#FACC15] text-slate-950"
                      : "bg-white/10 border border-indigo-300/25 text-indigo-100 hover:bg-white/15"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-[#060926]">
            {loading && !data ? (
              <div className="p-10 text-center text-sm text-indigo-200">
                Loading coupon directory...
              </div>
            ) : filteredCoupons.length === 0 ? (
              <div className="p-10 text-center space-y-2.5">
                <TicketPercent className="w-9 h-9 text-indigo-400/60 mx-auto" />
                <p className="text-sm font-bold text-white">No coupons found</p>
                <p className="text-xs text-indigo-200/75 max-w-sm mx-auto">
                  Create a coupon code on the builder to display live discounts on targeted products.
                </p>
              </div>
            ) : (
              <div className="p-3 sm:p-5 space-y-3">
                {filteredCoupons.map((coupon) => {
                  const status = getLifecycleStatus(coupon, nowMs);
                  const statusTone =
                    status === "active"
                      ? "text-emerald-300"
                      : status === "scheduled"
                      ? "text-cyan-300"
                      : status === "paused"
                      ? "text-amber-300"
                      : "text-rose-300";
                  const statusText =
                    status === "active"
                      ? `Active · ${formatCouponTimeRemaining(coupon.expiresAt, nowMs)}`
                      : status === "scheduled"
                      ? `Scheduled (${new Date(coupon.startsAt!).toLocaleDateString()})`
                      : status === "limit_reached"
                      ? "Limit Reached"
                      : status === "expired"
                      ? "Expired"
                      : "Paused";

                  const targetNames = coupon.appliesToAllProducts
                    ? []
                    : coupon.applicableProductIds
                        .map((id) => productById.get(id)?.title)
                        .filter((n): n is string => Boolean(n));

                  const discountLabel =
                    coupon.discountType === "fixed"
                      ? `${formatTaka(coupon.discountValue, sym)} OFF`
                      : `${coupon.discountValue}% OFF${
                          coupon.maxDiscount
                            ? ` (max ${formatTaka(coupon.maxDiscount, sym)})`
                            : ""
                        }`;

                  return (
                    <div
                      key={coupon.id}
                      className="rounded-2xl border border-indigo-400/30 bg-gradient-to-b from-[#0E1547] to-[#080C2D] p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3.5 hover:border-cyan-400/50 transition-all shadow-[0_10px_28px_rgba(3,5,24,0.45)]"
                    >
                      <div className="space-y-1.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                          <button
                            type="button"
                            onClick={() => void handleCopyCode(coupon.code)}
                            className="inline-flex items-center gap-1.5 font-mono text-sm sm:text-base font-black text-[#FACC15] hover:text-amber-300 cursor-pointer"
                            title="Copy coupon code"
                          >
                            <span>{coupon.code}</span>
                            {copiedCode === coupon.code ? (
                              <Check className="w-3.5 h-3.5 text-emerald-300" />
                            ) : (
                              <Copy className="w-3.5 h-3.5 text-indigo-300" />
                            )}
                          </button>
                          <span aria-hidden="true" className="text-indigo-400/60">
                            ·
                          </span>
                          <span className="font-mono text-xs font-extrabold text-emerald-300 tabular-nums">
                            {discountLabel}
                          </span>
                          <span aria-hidden="true" className="text-indigo-400/60">
                            ·
                          </span>
                          <span className={`text-xs font-bold ${statusTone}`}>{statusText}</span>
                        </div>

                        {coupon.title && (
                          <p className="text-xs font-semibold text-white">{coupon.title}</p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-indigo-100/80">
                          <span className="font-mono tabular-nums">
                            {coupon.minOrderAmount > 0
                              ? `Min buy ${formatTaka(coupon.minOrderAmount, sym)}`
                              : "No min spend"}
                          </span>
                          <span aria-hidden="true" className="text-indigo-400/60">
                            ·
                          </span>
                          <span className="font-mono tabular-nums">
                            Used: {coupon.usedCount}
                            {coupon.usageLimit ? ` / ${coupon.usageLimit}` : ""}
                          </span>
                          {coupon.expiresAt && (
                            <>
                              <span aria-hidden="true" className="text-indigo-400/60">
                                ·
                              </span>
                              <span>
                                Ends{" "}
                                {new Date(coupon.expiresAt).toLocaleString(undefined, {
                                  month: "short",
                                  day: "numeric",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                })}
                              </span>
                            </>
                          )}
                          {coupon.createdByUsername && (
                            <>
                              <span aria-hidden="true" className="text-indigo-400/60">
                                ·
                              </span>
                              <span className="font-mono text-cyan-300">
                                @{coupon.createdByUsername}
                              </span>
                            </>
                          )}
                        </div>

                        <p className="text-[11px] text-indigo-200/80">
                          <span className="font-bold text-indigo-100">Products: </span>
                          {coupon.appliesToAllProducts
                            ? "All Store Products"
                            : targetNames.length > 0
                            ? `${targetNames.slice(0, 3).join(", ")}${
                                targetNames.length > 3 ? ` +${targetNames.length - 3} more` : ""
                              }`
                            : `${coupon.applicableProductIds.length} product(s)`}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-indigo-400/20">
                        <button
                          type="button"
                          disabled={busyId === coupon.id}
                          onClick={() => void handleToggleActive(coupon)}
                          className="min-h-[38px] px-3 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-indigo-100 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap disabled:opacity-50"
                          title={coupon.isActive ? "Pause coupon" : "Activate coupon"}
                        >
                          {coupon.isActive ? (
                            <>
                              <Pause className="w-3.5 h-3.5 text-amber-300" />
                              <span>Pause</span>
                            </>
                          ) : (
                            <>
                              <Play className="w-3.5 h-3.5 text-emerald-300" />
                              <span>Enable</span>
                            </>
                          )}
                        </button>

                        <button
                          type="button"
                          onClick={() => startEdit(coupon)}
                          className="min-h-[38px] px-3 rounded-xl border border-indigo-400/35 bg-[#10184D] hover:bg-[#19256E] text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                          title="Edit coupon"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[#FACC15]" />
                          <span>Edit</span>
                        </button>

                        {confirmDeleteId === coupon.id ? (
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              disabled={busyId === coupon.id}
                              onClick={() => void handleDelete(coupon.id)}
                              className="min-h-[38px] px-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              Confirm
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(null)}
                              className="min-h-[38px] px-2.5 rounded-xl border border-indigo-400/30 text-xs font-semibold text-indigo-200 cursor-pointer"
                            >
                              No
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(coupon.id)}
                            className="min-h-[38px] w-[38px] rounded-xl border border-rose-400/35 bg-rose-500/15 hover:bg-rose-500/30 text-rose-200 inline-flex items-center justify-center cursor-pointer"
                            title="Delete coupon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
