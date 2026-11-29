import React, { useMemo, useState } from "react";
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Lock,
  Mail,
  Receipt,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Wallet,
  XCircle,
} from "lucide-react";
import { formatTaka } from "../LotteryVisuals";
import { getFulfillmentStatusLabel, getShopProductImage } from "../../lib/shopMedia";
import type { PublicUser, ShopItem, ShopOrderRecord } from "../../types/lottery";
import { ShopOrdersBannerArt } from "./ShopOrdersBannerArt";

interface ShopOrdersWorkspaceProps {
  user: PublicUser | null;
  siteName: string;
  currencySymbol: string;
  orders: ShopOrderRecord[];
  catalogProducts: ShopItem[];
  loading: boolean;
  copiedKey: string | null;
  onCopyText: (text: string, key: string, label: string) => void | Promise<void>;
  onRefresh: () => void;
  onOpenCatalog: () => void;
  onRequireAuth: () => void;
}

type OrderFilterTab = "all" | "completed" | "pending";

function isOrderCompleted(order: ShopOrderRecord): boolean {
  return (
    order.fulfillmentStatus === "delivered" ||
    order.fulfillmentStatus === "auto_delivered"
  );
}

function isOrderCancelled(order: ShopOrderRecord): boolean {
  return order.fulfillmentStatus === "cancelled" || order.paymentStatus === "rejected";
}

function formatOrderStatusBadge(order: ShopOrderRecord): {
  text: string;
  variant: "completed" | "cancelled" | "pending";
} {
  if (isOrderCancelled(order)) {
    return { text: "Cancelled", variant: "cancelled" };
  }
  if (isOrderCompleted(order)) {
    return {
      text: getFulfillmentStatusLabel(order.fulfillmentStatus),
      variant: "completed",
    };
  }
  if (order.paymentStatus === "pending_verification") {
    return { text: "Payment Pending Check", variant: "pending" };
  }
  return {
    text: getFulfillmentStatusLabel(order.fulfillmentStatus),
    variant: "pending",
  };
}

function formatOrderTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dd = String(date.getDate()).padStart(2, "0");
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, "0");
  const min = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${dd}/${mm}/${yyyy}, ${hh}:${min}:${ss}`;
}

export function ShopOrdersWorkspace({
  user,
  siteName,
  currencySymbol,
  orders,
  catalogProducts,
  loading,
  copiedKey,
  onCopyText,
  onRefresh,
  onOpenCatalog,
  onRequireAuth,
}: ShopOrdersWorkspaceProps) {
  const [filterTab, setFilterTab] = useState<OrderFilterTab>("all");
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const productById = useMemo(() => {
    const map = new Map<string, ShopItem>();
    for (const p of catalogProducts) {
      map.set(p.id, p);
    }
    return map;
  }, [catalogProducts]);

  const completedOrders = useMemo(
    () => orders.filter((ord) => isOrderCompleted(ord)),
    [orders]
  );

  const pendingOrders = useMemo(
    () => orders.filter((ord) => !isOrderCompleted(ord) && !isOrderCancelled(ord)),
    [orders]
  );

  const filteredOrders = useMemo(() => {
    if (filterTab === "completed") return completedOrders;
    if (filterTab === "pending") return pendingOrders;
    return orders;
  }, [filterTab, orders, completedOrders, pendingOrders]);

  const resolveOrderThumbnail = (ord: ShopOrderRecord): string => {
    const matched = productById.get(ord.itemId);
    if (matched) return getShopProductImage(matched);
    return getShopProductImage({
      id: ord.itemId,
      kind: "product",
      category: ord.category || "digital",
      spinsGranted: 0,
    });
  };

  return (
    <section className="max-w-4xl mx-auto px-3.5 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-4 sm:space-y-5">
      {/* Periwinkle-Violet to Royal-Blue Hero Banner */}
      <div className="relative overflow-hidden rounded-[22px] bg-gradient-to-r from-[#7C68F5] via-[#3A53EE] to-[#1D6EF5] px-4 py-4 sm:px-7 sm:py-5 text-white shadow-[0_14px_34px_rgba(37,99,235,0.24)]">
        {/* Soft glossy highlights */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-14 left-12 w-56 h-56 rounded-full bg-white/15 blur-2xl"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 right-8 w-64 h-44 rounded-full bg-sky-300/20 blur-xl"
        />

        <div className="relative z-10 flex items-center gap-3 sm:gap-5">
          <ShopOrdersBannerArt className="w-24 h-20 sm:w-32 sm:h-28 -my-1 shrink-0" />

          <div className="min-w-0 flex-1">
            <h1 className="text-[22px] sm:text-[28px] font-extrabold tracking-tight text-white leading-tight">
              My Shop Orders
            </h1>
            <p className="mt-1 text-[11.5px] sm:text-[13px] text-blue-50/95 leading-snug max-w-md">
              Track Digital files, Cyber Packs, Physical shipments, SMM orders &amp; Agent Wallet payments.
            </p>
          </div>
        </div>
      </div>

      {/* Toolbar: Refresh + Filter Pills (All / Completed / Pending) */}
      {user && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <button
            type="button"
            onClick={onRefresh}
            className="min-h-[42px] px-4 rounded-full bg-white hover:bg-slate-50 active:scale-[0.98] border border-slate-200/80 shadow-[0_6px_16px_rgba(15,23,42,0.06)] text-xs sm:text-[13px] font-bold text-[#0F172A] inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all"
          >
            <RefreshCw className={`w-4 h-4 text-[#0F172A] shrink-0 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab("all")}
            className={`min-h-[42px] px-4 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              filterTab === "all"
                ? "bg-gradient-to-r from-[#0F52F5] to-[#1D4ED8] text-white shadow-[0_6px_16px_rgba(29,78,216,0.28)]"
                : "bg-white hover:bg-slate-50 border border-slate-200/80 shadow-[0_4px_12px_rgba(15,23,42,0.04)] text-[#0F172A]"
            }`}
          >
            <ShoppingBag className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums">All ({orders.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab("completed")}
            className={`min-h-[42px] px-4 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              filterTab === "completed"
                ? "bg-gradient-to-r from-[#0F52F5] to-[#1D4ED8] text-white shadow-[0_6px_16px_rgba(29,78,216,0.28)]"
                : "bg-white hover:bg-slate-50 border border-slate-200/80 shadow-[0_4px_12px_rgba(15,23,42,0.04)] text-[#0F172A]"
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums">Completed{completedOrders.length ? ` (${completedOrders.length})` : ""}</span>
          </button>

          <button
            type="button"
            onClick={() => setFilterTab("pending")}
            className={`min-h-[42px] px-4 rounded-full text-xs sm:text-[13px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
              filterTab === "pending"
                ? "bg-gradient-to-r from-[#0F52F5] to-[#1D4ED8] text-white shadow-[0_6px_16px_rgba(29,78,216,0.28)]"
                : "bg-white hover:bg-slate-50 border border-slate-200/80 shadow-[0_4px_12px_rgba(15,23,42,0.04)] text-[#0F172A]"
            }`}
          >
            <Clock className="w-3.5 h-3.5 shrink-0" />
            <span className="tabular-nums">Pending{pendingOrders.length ? ` (${pendingOrders.length})` : ""}</span>
          </button>
        </div>
      )}

      {/* Orders List / States */}
      {!user ? (
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-8 sm:p-12 text-center shadow-[0_10px_28px_rgba(15,23,42,0.05)] space-y-3.5">
          <div className="w-14 h-14 rounded-full bg-[#E8F0FE] text-[#1D4ED8] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base sm:text-lg font-extrabold text-[#0F172A]">
              Sign in to view your Shop orders
            </p>
            <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
              Access instant digital downloads, email delivery logs, and live order fulfillment updates.
            </p>
          </div>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] px-6 py-2.5 rounded-full bg-gradient-to-r from-[#103FC8] to-[#5B21B6] hover:brightness-110 text-white text-xs sm:text-sm font-bold shadow-[0_8px_20px_rgba(29,78,216,0.28)] cursor-pointer transition-all"
          >
            Sign In
          </button>
        </div>
      ) : loading && orders.length === 0 ? (
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-12 text-center text-sm font-medium text-slate-500 shadow-[0_10px_28px_rgba(15,23,42,0.05)]">
          Loading your Shop orders...
        </div>
      ) : filteredOrders.length === 0 ? (
        <div className="rounded-[22px] border border-slate-200/80 bg-white p-10 sm:p-12 text-center shadow-[0_10px_28px_rgba(15,23,42,0.05)] space-y-3">
          <div className="w-14 h-14 rounded-full bg-[#EEF2FF] text-[#4F46E5] flex items-center justify-center mx-auto">
            <Receipt className="w-6 h-6" />
          </div>
          <p className="text-base font-bold text-[#0F172A]">
            {orders.length === 0
              ? "No Shop orders yet"
              : filterTab === "completed"
              ? "No completed orders yet"
              : "No pending orders"}
          </p>
          <p className="text-xs sm:text-sm text-slate-500 max-w-sm mx-auto">
            {orders.length === 0
              ? "Browse Digital products, Cyber Packs, Physical items, or Agent Store offers to place your first order."
              : "Switch tabs above to view your other order statuses."}
          </p>
          {orders.length === 0 && (
            <button
              type="button"
              onClick={onOpenCatalog}
              className="min-h-[42px] px-5 py-2 rounded-full bg-gradient-to-r from-[#0F52F5] to-[#1D4ED8] text-white text-xs font-bold shadow-[0_6px_16px_rgba(29,78,216,0.25)] cursor-pointer"
            >
              Browse Store Catalog
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {filteredOrders.map((ord) => {
            const status = formatOrderStatusBadge(ord);
            const isExpanded = expandedOrderId === ord.id;
            const thumbSrc = resolveOrderThumbnail(ord);
            const copyId = `ord_page:${ord.id}`;
            const isCopied = copiedKey === copyId;
            const paymentLabel = ord.paymentTargetLabel
              ? ord.paymentTargetLabel
              : ord.paymentMethod === "wallet" || !ord.paymentMethod
              ? "Store Wallet"
              : `${ord.paymentMethod}${ord.trxId ? ` (${ord.trxId})` : ""}`;

            const statusBadgeClass =
              status.variant === "completed"
                ? "bg-[#DCFCE7] text-[#15803D]"
                : status.variant === "cancelled"
                ? "bg-[#FEE2E2] text-[#B91C1C]"
                : "bg-[#FEF3C7] text-[#92400E]";

            return (
              <article
                key={ord.id}
                className={`rounded-[22px] bg-white border transition-all duration-150 shadow-[0_8px_24px_rgba(15,23,42,0.06)] overflow-hidden ${
                  isExpanded
                    ? "border-[#93B4FF] shadow-[0_12px_30px_rgba(29,78,216,0.12)]"
                    : "border-slate-200/80 hover:border-indigo-200"
                }`}
              >
                <div className="p-3.5 sm:p-5 flex items-start gap-3.5 sm:gap-4">
                  {/* Left Product Square Artwork Thumbnail */}
                  <div className="w-[84px] h-[84px] sm:w-[96px] sm:h-[96px] rounded-2xl overflow-hidden bg-[#081230] border border-slate-200/70 shadow-xs shrink-0">
                    <img
                      src={thumbSrc}
                      alt={ord.itemTitle}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>

                  {/* Right Order Details Column */}
                  <div className="flex-1 min-w-0 space-y-2">
                    {/* Title & Lavender Price Pill */}
                    <div className="flex items-start justify-between gap-2.5">
                      <h2 className="text-[15px] sm:text-[17px] font-extrabold text-[#0F172A] leading-snug break-words">
                        {ord.itemTitle}
                        {ord.quantity && ord.quantity > 1 ? ` ×${ord.quantity}` : ""}
                      </h2>
                      <span className="px-3.5 py-1 rounded-full bg-[#ECEBFF] text-[#1E1B4B] font-mono text-sm sm:text-[15px] font-extrabold tabular-nums whitespace-nowrap shrink-0">
                        {formatTaka(ord.amount, currencySymbol)}
                      </span>
                    </div>

                    {/* Payment Source & Timestamp */}
                    <p className="flex items-center gap-1.5 text-[11.5px] sm:text-[12px] text-slate-500 font-medium tabular-nums">
                      <Calendar className="w-3.5 h-3.5 text-[#3B82F6] shrink-0" />
                      <span className="truncate">
                        {paymentLabel} · {formatOrderTimestamp(ord.createdAt)}
                      </span>
                    </p>

                    {/* Status Pill + Expand Disclosure Chevron */}
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11.5px] sm:text-[12px] font-bold whitespace-nowrap ${statusBadgeClass}`}
                      >
                        {status.variant === "completed" ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#16A34A] shrink-0" />
                        ) : status.variant === "cancelled" ? (
                          <XCircle className="w-3.5 h-3.5 text-[#DC2626] shrink-0" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
                        )}
                        <span>{status.text}</span>
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedOrderId((prev) => (prev === ord.id ? null : ord.id))
                        }
                        aria-label={isExpanded ? "Hide order details" : "Show order details"}
                        aria-expanded={isExpanded}
                        className="w-8 h-8 rounded-full bg-[#EFF4FF] hover:bg-[#E0EAFF] text-[#1D4ED8] flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                      >
                        <ChevronRight
                          className={`w-4 h-4 transition-transform duration-150 ${
                            isExpanded ? "rotate-90" : ""
                          }`}
                        />
                      </button>
                    </div>

                    {/* Customer Email Pill */}
                    {ord.customerEmail && (
                      <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F1F5FF] border border-[#E0E8FF] text-[11.5px] sm:text-[12px] text-slate-600 max-w-full">
                        <Mail className="w-3.5 h-3.5 text-[#1D4ED8] shrink-0" />
                        <span className="truncate">
                          Email:{" "}
                          <strong className="font-bold text-[#0F172A]">{ord.customerEmail}</strong>{" "}
                          {ord.emailSent ? "(Sent)" : "(Queued)"}
                        </span>
                      </div>
                    )}

                    {/* Digital Download Button */}
                    {ord.downloadUrl && ord.paymentStatus === "paid" && (
                      <div>
                        <a
                          href={ord.downloadUrl}
                          download={ord.digitalFileName || undefined}
                          className="w-full sm:w-auto min-h-[40px] px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
                        >
                          <Download className="w-4 h-4 shrink-0" />
                          <span>
                            Download Digital File{ord.digitalFileName ? ` (${ord.digitalFileName})` : ""}
                          </span>
                        </a>
                      </div>
                    )}

                    {/* Delivered Content Dark Royal-Navy Highlight Bar */}
                    {ord.deliveredContent && (
                      <div className="rounded-2xl bg-gradient-to-r from-[#071436] to-[#0E2457] px-3.5 py-2.5 text-white flex items-center justify-between gap-2.5 shadow-sm">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <Wallet className="w-4 h-4 text-[#93C5FD] shrink-0 mt-0.5" />
                          <span className="text-[12px] sm:text-[12.5px] font-semibold text-[#67E8F9] leading-snug break-words whitespace-pre-wrap">
                            {ord.deliveredContent}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void onCopyText(
                              ord.deliveredContent || "",
                              copyId,
                              "Delivery details copied!"
                            )
                          }
                          aria-label="Copy delivery details"
                          className="min-w-[34px] min-h-[34px] rounded-xl bg-white/10 hover:bg-white/20 text-slate-200 hover:text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
                        >
                          {isCopied ? (
                            <Check className="w-4 h-4 text-emerald-300" />
                          ) : (
                            <Copy className="w-4 h-4" />
                          )}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Expandable Extra Order Details Drawer */}
                {isExpanded && (
                  <div className="px-4 py-3 sm:px-5 bg-[#F8FAFF] border-t border-slate-200/75 text-xs text-slate-600 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                        Order ID: #{ord.id.slice(-10).toUpperCase()}
                      </span>
                      {ord.couponCode && (
                        <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[11px]">
                          Coupon: {ord.couponCode}
                          {ord.discountAmount
                            ? ` (-${formatTaka(ord.discountAmount, currencySymbol)})`
                            : ""}
                        </span>
                      )}
                    </div>

                    {!ord.deliveredContent && ord.rewardSummary && (
                      <p className="flex items-start gap-1.5 text-slate-700">
                        <Clock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{ord.rewardSummary}</span>
                      </p>
                    )}

                    {ord.trxId && (
                      <p className="text-[11.5px]">
                        Transaction ID:{" "}
                        <strong className="font-mono text-[#0F172A]">{ord.trxId}</strong>
                      </p>
                    )}
                    {ord.gameUid && (
                      <p className="text-[11.5px]">
                        Game UID / Account ID:{" "}
                        <strong className="font-mono text-[#0F172A]">{ord.gameUid}</strong>
                      </p>
                    )}
                    {ord.targetLink && (
                      <p className="text-[11.5px] break-all">
                        Target URL:{" "}
                        <strong className="text-[#0F172A]">{ord.targetLink}</strong>
                      </p>
                    )}
                    {ord.shippingAddress && (
                      <p className="text-[11.5px]">
                        Shipping Address:{" "}
                        <strong className="text-[#0F172A]">{ord.shippingAddress}</strong>
                      </p>
                    )}
                    {ord.customNote && (
                      <p className="text-[11.5px]">
                        Custom Note: <span className="text-[#0F172A]">{ord.customNote}</span>
                      </p>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Security Trust Footer Strip */}
      <div className="pt-2 pb-4 flex items-center justify-center gap-3">
        <div aria-hidden="true" className="h-px flex-1 max-w-[48px] bg-slate-300/75" />
        <div className="px-4 py-2 rounded-full bg-[#EAF0FF] border border-[#D4E0FF] text-[11.5px] sm:text-xs font-semibold text-[#1D4ED8] inline-flex items-center gap-2 text-center">
          <ShieldCheck className="w-4 h-4 text-[#1D4ED8] shrink-0" />
          <span>Your orders are safe and secure with {siteName || "Lottery Winner"}</span>
        </div>
        <div aria-hidden="true" className="h-px flex-1 max-w-[48px] bg-slate-300/75" />
      </div>
    </section>
  );
}
