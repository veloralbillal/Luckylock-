import type {
  LotteryCampaign,
  PublicOverviewResponse,
  SeoConfig,
  SeoPageKey,
  ShopItem,
} from "../types/lottery";
import { getShopCategoryLabel, getShopProductImage, resolveShopCategory } from "./shopMedia";

const DEFAULT_OG_COVER = "/og-share-cover.jpg";

function upsertMetaTag(attr: "name" | "property", key: string, content: string) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
  if (!content) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("meta");
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute("content", content);
}

function upsertCanonical(href: string) {
  if (typeof document === "undefined") return;
  let el = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!href) {
    if (el) el.remove();
    return;
  }
  if (!el) {
    el = document.createElement("link");
    el.setAttribute("rel", "canonical");
    document.head.appendChild(el);
  }
  el.setAttribute("href", href);
}

function upsertJsonLd(blocks: Record<string, unknown>[]) {
  if (typeof document === "undefined") return;
  const existing = document.getElementById("lw-seo-jsonld");
  if (!blocks || blocks.length === 0) {
    if (existing) existing.remove();
    return;
  }
  const script = existing || document.createElement("script");
  script.id = "lw-seo-jsonld";
  script.setAttribute("type", "application/ld+json");
  script.textContent = JSON.stringify(blocks.length === 1 ? blocks[0] : blocks);
  if (!existing) {
    document.head.appendChild(script);
  }
}

function toAbsUrl(origin: string, pathOrUrl?: string | null): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const raw = (pathOrUrl || "").trim();
  if (!raw || raw.startsWith("data:")) return `${cleanOrigin}${DEFAULT_OG_COVER}`;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${cleanOrigin}${raw.startsWith("/") ? raw : `/${raw}`}`;
}

function interpolate(tpl: string, vars: Record<string, string>): string {
  return tpl.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, k: string) => vars[k] ?? "");
}

export interface ClientSeoContext {
  screen: string;
  overview: PublicOverviewResponse | null;
  activeCampaign?: LotteryCampaign | null;
  activeProduct?: ShopItem | null;
  shopProductId?: string | null;
}

export function syncClientSeoMetadata(ctx: ClientSeoContext) {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  const seo: SeoConfig | undefined = ctx.overview?.settings?.seoConfig;
  if (seo && seo.enabled === false) return;

  const siteName = seo?.siteName || ctx.overview?.settings?.siteName || "Lottery Winner";
  const sep = seo?.titleSeparator || " | ";
  const currency = ctx.overview?.settings?.currencySymbol || "৳";
  const currencyCode = ctx.overview?.settings?.checkoutBrand?.currencyCode || "BDT";
  const origin = (seo?.canonicalBaseUrl || window.location.origin).replace(/\/+$/, "");
  const defaultOg = toAbsUrl(origin, seo?.ogImageUrl || DEFAULT_OG_COVER);

  // Private / Console screens
  if (
    ctx.screen === "admin" ||
    ctx.screen === "admin-inbox-chat" ||
    ctx.screen === "admin-referral-user" ||
    ctx.screen === "admin-user-details" ||
    ctx.screen === "agent" ||
    ctx.screen === "wallet" ||
    ctx.screen === "wallet-deposit" ||
    ctx.screen === "wallet-withdraw" ||
    ctx.screen === "dashboard" ||
    ctx.screen === "profile-otp" ||
    ctx.screen === "profile-video-promo" ||
    ctx.screen === "support-rep" ||
    ctx.screen === "install"
  ) {
    const label = ctx.screen.startsWith("admin")
      ? "Admin Console"
      : ctx.screen === "agent"
      ? "Agent Portal"
      : ctx.screen.startsWith("wallet")
      ? "Wallet & Payments"
      : ctx.screen === "install"
      ? "Platform Installer"
      : "Member Account";
    const title = `${label}${sep}${siteName}`;
    document.title = title;
    upsertMetaTag("name", "robots", seo?.disallowPrivateRoutes !== false ? "noindex, nofollow" : "index, follow");
    upsertMetaTag("property", "og:title", title);
    upsertMetaTag("property", "og:image", defaultOg);
    upsertCanonical(`${origin}${window.location.pathname}`);
    upsertJsonLd([]);
    return;
  }

  // Shop Product Detail Screen
  if (ctx.screen === "shop-product" && ctx.activeProduct) {
    const prod = ctx.activeProduct;
    const catLabel = getShopCategoryLabel(resolveShopCategory(prod));
    const vars = {
      name: prod.title,
      category: catLabel,
      price: String(prod.price),
      currency,
      siteName,
    };
    const title = seo?.productTitleTemplate
      ? interpolate(seo.productTitleTemplate, vars)
      : `${prod.title} — ${currency}${prod.price}${sep}${siteName}`;
    const desc =
      prod.description && prod.description.trim().length >= 25
        ? prod.description.trim().slice(0, 165)
        : seo?.productDescriptionTemplate
        ? interpolate(seo.productDescriptionTemplate, vars)
        : `Buy ${prod.title} for ${currency}${prod.price} at ${siteName}.`;
    const prodImg = toAbsUrl(origin, getShopProductImage(prod));
    const canonical = `${origin}/shop/product/${encodeURIComponent(prod.id)}`;
    const isActive = prod.isActive !== false;

    document.title = title;
    upsertMetaTag("name", "description", desc);
    upsertMetaTag("name", "keywords", `${prod.title}, ${catLabel}, ${seo?.defaultKeywords || ""}`);
    upsertMetaTag("name", "robots", isActive ? seo?.robotsDefault || "index, follow" : "noindex, follow");
    upsertCanonical(canonical);
    upsertMetaTag("property", "og:type", "product");
    upsertMetaTag("property", "og:url", canonical);
    upsertMetaTag("property", "og:title", title);
    upsertMetaTag("property", "og:description", desc);
    upsertMetaTag("property", "og:image", prodImg);
    upsertMetaTag("name", "twitter:card", seo?.twitterCard || "summary_large_image");
    upsertMetaTag("name", "twitter:title", title);
    upsertMetaTag("name", "twitter:description", desc);
    upsertMetaTag("name", "twitter:image", prodImg);

    if (seo?.enableJsonLd !== false) {
      const inStock =
        isActive && (prod.stock === null || prod.stock === undefined || prod.stock > 0);
      upsertJsonLd([
        {
          "@context": "https://schema.org",
          "@type": "Product",
          name: prod.title,
          description: desc,
          image: [prodImg],
          sku: prod.id,
          category: catLabel,
          offers: {
            "@type": "Offer",
            url: canonical,
            priceCurrency: currencyCode,
            price: String(prod.price),
            availability: inStock ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
          },
        },
      ]);
    }
    return;
  }

  // Lottery / Campaign Detail Screen
  if ((ctx.screen === "lottery-details" || ctx.screen === "campaign") && ctx.activeCampaign) {
    const lot = ctx.activeCampaign;
    const vars = {
      name: lot.name,
      prize: String(lot.prizeAmount),
      fee: String(lot.entryFee),
      currency,
      status: lot.status,
      siteName,
    };
    const title = seo?.lotteryTitleTemplate
      ? interpolate(seo.lotteryTitleTemplate, vars)
      : `${lot.name} — Win ${currency}${lot.prizeAmount}${sep}${siteName}`;
    const desc =
      lot.details && lot.details.trim().length >= 25
        ? lot.details.trim().slice(0, 165)
        : seo?.lotteryDescriptionTemplate
        ? interpolate(seo.lotteryDescriptionTemplate, vars)
        : `Enter ${lot.name} for ${currency}${lot.entryFee} and win ${currency}${lot.prizeAmount}.`;
    const canonical = `${origin}/lottery/${encodeURIComponent(lot.slug)}`;

    document.title = title;
    upsertMetaTag("name", "description", desc);
    upsertMetaTag("name", "robots", seo?.robotsDefault || "index, follow");
    upsertCanonical(canonical);
    upsertMetaTag("property", "og:type", "website");
    upsertMetaTag("property", "og:url", canonical);
    upsertMetaTag("property", "og:title", title);
    upsertMetaTag("property", "og:description", desc);
    upsertMetaTag("property", "og:image", defaultOg);
    upsertMetaTag("name", "twitter:title", title);
    upsertMetaTag("name", "twitter:description", desc);
    upsertMetaTag("name", "twitter:image", defaultOg);
    return;
  }

  // Public Pages
  let pageKey: SeoPageKey = "home";
  let canonicalPath = "/";
  if (ctx.screen === "shop" || ctx.screen === "shop-cart" || ctx.screen === "shop-checkout") {
    pageKey = "shop";
    canonicalPath = "/shop";
  } else if (ctx.screen === "referrals") {
    pageKey = "referrals";
    canonicalPath = "/referrals";
  } else if (ctx.screen === "lucky-wheel") {
    pageKey = "lucky_wheel";
    canonicalPath = "/lucky-wheel";
  } else if (ctx.screen === "daily-task") {
    pageKey = "daily_task";
    canonicalPath = "/daily-task";
  } else if (ctx.screen === "chat" || ctx.screen === "chat-community" || ctx.screen === "chat-direct") {
    pageKey = "chat";
    canonicalPath = "/chat";
  }

  const ov = seo?.pageOverrides?.[pageKey];
  const title = ov?.title || seo?.defaultTitle || `${siteName} — Audited Lottery & Digital Shop`;
  const desc =
    ov?.description ||
    seo?.defaultDescription ||
    "Production-grade Lottery, Digital Shop & Instant MFS Rewards platform.";
  const keywords = ov?.keywords || seo?.defaultKeywords || "";
  const ogImg = toAbsUrl(origin, ov?.ogImageUrl || seo?.ogImageUrl || DEFAULT_OG_COVER);
  const canonical = `${origin}${canonicalPath}`;

  document.title = title;
  upsertMetaTag("name", "description", desc);
  if (keywords) upsertMetaTag("name", "keywords", keywords);
  upsertMetaTag("name", "robots", ov?.robots || seo?.robotsDefault || "index, follow");
  upsertCanonical(canonical);
  upsertMetaTag("property", "og:type", "website");
  upsertMetaTag("property", "og:site_name", siteName);
  upsertMetaTag("property", "og:url", canonical);
  upsertMetaTag("property", "og:title", title);
  upsertMetaTag("property", "og:description", desc);
  upsertMetaTag("property", "og:image", ogImg);
  upsertMetaTag("name", "twitter:card", seo?.twitterCard || "summary_large_image");
  upsertMetaTag("name", "twitter:title", title);
  upsertMetaTag("name", "twitter:description", desc);
  upsertMetaTag("name", "twitter:image", ogImg);
}
