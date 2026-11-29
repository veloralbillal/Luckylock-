import type { Request } from "express";
import type {
  Lottery,
  LotteryDatabase,
  SeoAuditCheck,
  SeoAuditResult,
  SeoConfig,
  SeoPageKey,
  SeoPageOverride,
  SeoRobotsDirective,
  ShopCategory,
  ShopItem,
} from "../types";

export const DEFAULT_OG_COVER_PATH = "/og-share-cover.jpg";
export const DEFAULT_ORG_LOGO_PATH = "/pwa-512x512.png";

const SHOP_IMAGE_KEY_MAP: Record<string, string> = {
  digital: "/src/assets/images/shop_cat_digital_1795260865616.jpg",
  physical: "/src/assets/images/shop_cat_physical_1795260865350.jpg",
  smm: "/src/assets/images/shop_cat_smm_1795260865505.jpg",
  cyber_carrom: "/src/assets/images/shop_cyber_carrom_1795260865122.jpg",
  cyber_freefire: "/src/assets/images/shop_cyber_freefire_1795260864836.jpg",
  spin_single: "/src/assets/images/shop_spin_single_1795260049274.jpg",
  spin_bundle: "/src/assets/images/shop_spin_bundle_1795260048460.jpg",
  ticket_fast: "/src/assets/images/shop_ticket_fast_1795260048465.jpg",
  ticket_mega: "/src/assets/images/shop_ticket_mega_1795260047602.jpg",
};

const SHOP_PRODUCT_ID_MAP: Record<string, string> = {
  shop_spin_1: SHOP_IMAGE_KEY_MAP.spin_single,
  shop_spin_5: SHOP_IMAGE_KEY_MAP.spin_bundle,
  shop_tkt_fast10: SHOP_IMAGE_KEY_MAP.ticket_fast,
  shop_tkt_mega: SHOP_IMAGE_KEY_MAP.ticket_mega,
  shop_dig_canva: SHOP_IMAGE_KEY_MAP.digital,
  shop_dig_win11: SHOP_IMAGE_KEY_MAP.digital,
  shop_phys_headset: SHOP_IMAGE_KEY_MAP.physical,
  shop_phys_watch: SHOP_IMAGE_KEY_MAP.physical,
  shop_phys_carrom: SHOP_IMAGE_KEY_MAP.cyber_carrom,
  shop_smm_yt: SHOP_IMAGE_KEY_MAP.smm,
  shop_smm_fb: SHOP_IMAGE_KEY_MAP.smm,
  shop_smm_tiktok: SHOP_IMAGE_KEY_MAP.smm,
  shop_cyber_carrom: SHOP_IMAGE_KEY_MAP.cyber_carrom,
  shop_cyber_ff_1080: SHOP_IMAGE_KEY_MAP.cyber_freefire,
  shop_cyber_ff_evo: SHOP_IMAGE_KEY_MAP.cyber_freefire,
  shop_cyber_pubg: SHOP_IMAGE_KEY_MAP.cyber_freefire,
  shop_ond_logo: SHOP_IMAGE_KEY_MAP.digital,
  shop_ond_sourcing: SHOP_IMAGE_KEY_MAP.physical,
};

function sanitizeStr(input: unknown, maxLen: number): string {
  if (typeof input !== "string") return "";
  return input
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function normalizeRobotsDirective(input: unknown, fallback: SeoRobotsDirective = "index, follow"): SeoRobotsDirective {
  if (
    input === "index, follow" ||
    input === "index, nofollow" ||
    input === "noindex, follow" ||
    input === "noindex, nofollow"
  ) {
    return input;
  }
  return fallback;
}

export function normalizeCanonicalBaseUrl(input: unknown): string {
  const raw = sanitizeStr(input, 220);
  if (!raw) return "";
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    return `${parsed.protocol}//${parsed.host}${parsed.pathname === "/" ? "" : parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

export function normalizeSeoImageField(input: unknown): string {
  const raw = sanitizeStr(input, 400);
  if (!raw) return "";
  if (raw.startsWith("data:")) return "";
  if (raw.startsWith("/")) return raw;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return raw;
    }
  } catch {
    return "";
  }
  return "";
}

export function createDefaultPageOverrides(siteName = "Lottery Winner"): Record<SeoPageKey, SeoPageOverride> {
  return {
    home: {
      title: `${siteName} — Audited Multi-Tier Lottery, Digital Shop & Instant MFS Rewards`,
      description:
        "Join verified SHA-256 lottery draws, instant bKash/Nagad/Rocket wallet payouts, Lucky Wheel bonus spins, and curated digital & gaming deals.",
      keywords: "lottery winner, online lottery bangladesh, bkash lottery, instant prize draw, digital shop, lucky wheel",
      ogImageUrl: "",
      robots: "index, follow",
    },
    shop: {
      title: `Digital & Gaming Shop Panel — Instant Auto-Delivery | ${siteName}`,
      description:
        "Buy Canva Pro, Windows 11 keys, Free Fire diamonds, Carrom Pool packs, SMM boosts, spin bundles, and lottery tickets with instant bKash, Nagad & Wallet checkout.",
      keywords: "digital shop bangladesh, free fire topup, canva pro bd, smm service, gaming topup bkash",
      ogImageUrl: "",
      robots: "index, follow",
    },
    referrals: {
      title: `Referral Rewards & Lifetime Commission Program | ${siteName}`,
      description:
        "Invite friends with your custom referral code and earn instant signup bonuses plus recurring commission on deposits and ticket purchases.",
      keywords: "referral bonus bangladesh, earn money invite friends, passive commission program",
      ogImageUrl: "",
      robots: "index, follow",
    },
    lucky_wheel: {
      title: `Lucky Wheel Bonus Spins — Win Instant Cash & Credits | ${siteName}`,
      description:
        "Spin the audited Lucky Wheel to win instant wallet cash rewards, bonus spin credits, and promo prizes credited directly to your balance.",
      keywords: "lucky wheel spin win, instant cash spin, bonus spin rewards",
      ogImageUrl: "",
      robots: "index, follow",
    },
    daily_task: {
      title: `Daily Micro-Tasks & Instant Wallet Rewards | ${siteName}`,
      description:
        "Complete verified daily tasks, social actions, and promo missions to earn instant Taka wallet payouts every day.",
      keywords: "daily task earn money, micro tasks bangladesh, instant wallet reward",
      ogImageUrl: "",
      robots: "index, follow",
    },
    chat: {
      title: `Community Chat & Live Winner Feed | ${siteName}`,
      description:
        "Connect with verified winners, district agents, and 24/7 customer support in real time.",
      keywords: "lottery community chat, verified winners feed, live agent support",
      ogImageUrl: "",
      robots: "index, follow",
    },
  };
}

export function createDefaultSeoConfig(
  siteName = "Lottery Winner",
  siteTagline = "Audited Multi-Tier Lottery & MFS Wallet Platform"
): SeoConfig {
  const cleanName = sanitizeStr(siteName, 80) || "Lottery Winner";
  const cleanTagline =
    sanitizeStr(siteTagline, 180) || "Audited Multi-Tier Lottery & MFS Wallet Platform";

  return {
    enabled: true,
    canonicalBaseUrl: "",
    siteName: cleanName,
    titleSeparator: " | ",
    defaultTitle: `${cleanName} — ${cleanTagline}`,
    defaultDescription:
      "Production-grade Lottery, Digital Shop & Instant MFS Rewards platform with cryptographic draws, verified winners, and bKash/Nagad/Rocket payouts.",
    defaultKeywords:
      "lottery winner, online draw bangladesh, bkash nagad rocket payout, digital store, free fire diamonds, lucky wheel, referral rewards",
    author: cleanName,
    locale: "en_US",
    themeColor: "#060D1E",
    robotsDefault: "index, follow",
    ogImageUrl: DEFAULT_OG_COVER_PATH,
    ogImageAlt: `${cleanName} — Verified Draws & Instant Digital Shop`,
    orgLogoUrl: DEFAULT_ORG_LOGO_PATH,
    twitterCard: "summary_large_image",
    twitterHandle: "",
    facebookAppId: "",
    googleSiteVerification: "",
    bingSiteVerification: "",
    yandexVerification: "",
    enableJsonLd: true,
    enableSitemap: true,
    enableRobotsTxt: true,
    disallowPrivateRoutes: true,
    productTitleTemplate: "{name} — {currency}{price} ({category}) | {siteName}",
    productDescriptionTemplate:
      "Buy {name} for only {currency}{price} at {siteName}. {category} with fast verified delivery via Wallet, bKash, Nagad, Rocket & Upay.",
    lotteryTitleTemplate: "{name} — Win {currency}{prize} (Entry {currency}{fee}) | {siteName}",
    lotteryDescriptionTemplate:
      "Enter {name} for {currency}{fee} and compete for the {currency}{prize} audited prize pool at {siteName}. Cryptographic draw & instant payout.",
    pageOverrides: createDefaultPageOverrides(cleanName),
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeSeoConfig(
  raw: Partial<SeoConfig> | undefined | null,
  siteName = "Lottery Winner",
  siteTagline = "Audited Multi-Tier Lottery & MFS Wallet Platform"
): SeoConfig {
  const defaults = createDefaultSeoConfig(siteName, siteTagline);
  if (!raw || typeof raw !== "object") {
    return defaults;
  }

  const rawOverrides = (raw.pageOverrides || {}) as Partial<Record<SeoPageKey, Partial<SeoPageOverride>>>;
  const pageKeys: SeoPageKey[] = ["home", "shop", "referrals", "lucky_wheel", "daily_task", "chat"];
  const mergedOverrides = { ...defaults.pageOverrides };
  for (const key of pageKeys) {
    const defOv = defaults.pageOverrides[key];
    const incOv = rawOverrides[key];
    if (incOv && typeof incOv === "object") {
      mergedOverrides[key] = {
        title: sanitizeStr(incOv.title, 160) || defOv.title,
        description: sanitizeStr(incOv.description, 320) || defOv.description,
        keywords: sanitizeStr(incOv.keywords, 300) || defOv.keywords,
        ogImageUrl: normalizeSeoImageField(incOv.ogImageUrl),
        robots: normalizeRobotsDirective(incOv.robots, defOv.robots),
      };
    }
  }

  const normalizedOgImage = normalizeSeoImageField(raw.ogImageUrl) || defaults.ogImageUrl;
  const normalizedOrgLogo = normalizeSeoImageField(raw.orgLogoUrl) || defaults.orgLogoUrl;

  return {
    enabled: raw.enabled !== false,
    canonicalBaseUrl: normalizeCanonicalBaseUrl(raw.canonicalBaseUrl),
    siteName: sanitizeStr(raw.siteName, 80) || defaults.siteName,
    titleSeparator:
      typeof raw.titleSeparator === "string" && raw.titleSeparator.length >= 1 && raw.titleSeparator.length <= 8
        ? raw.titleSeparator.replace(/[\u0000-\u001F\u007F]/g, "")
        : defaults.titleSeparator,
    defaultTitle: sanitizeStr(raw.defaultTitle, 160) || defaults.defaultTitle,
    defaultDescription: sanitizeStr(raw.defaultDescription, 320) || defaults.defaultDescription,
    defaultKeywords: sanitizeStr(raw.defaultKeywords, 400) || defaults.defaultKeywords,
    author: sanitizeStr(raw.author, 80) || defaults.author,
    locale: sanitizeStr(raw.locale, 24) || defaults.locale,
    themeColor: /^#[0-9A-Fa-f]{6}$/.test(String(raw.themeColor || ""))
      ? String(raw.themeColor)
      : defaults.themeColor,
    robotsDefault: normalizeRobotsDirective(raw.robotsDefault, defaults.robotsDefault),
    ogImageUrl: normalizedOgImage,
    ogImageAlt: sanitizeStr(raw.ogImageAlt, 160) || defaults.ogImageAlt,
    orgLogoUrl: normalizedOrgLogo,
    twitterCard: raw.twitterCard === "summary" ? "summary" : "summary_large_image",
    twitterHandle: sanitizeStr(raw.twitterHandle, 60),
    facebookAppId: sanitizeStr(raw.facebookAppId, 60),
    googleSiteVerification: sanitizeStr(raw.googleSiteVerification, 120),
    bingSiteVerification: sanitizeStr(raw.bingSiteVerification, 120),
    yandexVerification: sanitizeStr(raw.yandexVerification, 120),
    enableJsonLd: raw.enableJsonLd !== false,
    enableSitemap: raw.enableSitemap !== false,
    enableRobotsTxt: raw.enableRobotsTxt !== false,
    disallowPrivateRoutes: raw.disallowPrivateRoutes !== false,
    productTitleTemplate: sanitizeStr(raw.productTitleTemplate, 180) || defaults.productTitleTemplate,
    productDescriptionTemplate:
      sanitizeStr(raw.productDescriptionTemplate, 320) || defaults.productDescriptionTemplate,
    lotteryTitleTemplate: sanitizeStr(raw.lotteryTitleTemplate, 180) || defaults.lotteryTitleTemplate,
    lotteryDescriptionTemplate:
      sanitizeStr(raw.lotteryDescriptionTemplate, 320) || defaults.lotteryDescriptionTemplate,
    pageOverrides: mergedOverrides,
    updatedAt: typeof raw.updatedAt === "string" && raw.updatedAt ? raw.updatedAt : defaults.updatedAt,
  };
}

export function resolveRequestOrigin(req: Request, seo?: SeoConfig): string {
  if (seo?.canonicalBaseUrl) {
    const clean = normalizeCanonicalBaseUrl(seo.canonicalBaseUrl);
    if (clean) return clean;
  }

  const forwardedProto = String(req.headers["x-forwarded-proto"] || "")
    .split(",")[0]
    .trim()
    .toLowerCase();
  const forwardedHost = String(req.headers["x-forwarded-host"] || "")
    .split(",")[0]
    .trim();
  const hostHeader = forwardedHost || String(req.get("host") || "").trim();

  if (hostHeader) {
    const proto =
      forwardedProto === "https" || forwardedProto === "http"
        ? forwardedProto
        : req.secure || /aistudio|run\.app|vercel|netlify/i.test(hostHeader)
        ? "https"
        : req.protocol || "http";
    return `${proto}://${hostHeader}`.replace(/\/+$/, "");
  }

  const envUrl = normalizeCanonicalBaseUrl(process.env.APP_URL);
  if (envUrl) return envUrl;

  return "http://localhost:3000";
}

export function toAbsoluteSeoUrl(origin: string, urlOrPath: string): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const clean = (urlOrPath || "").trim();
  if (!clean || clean.startsWith("data:")) {
    return `${cleanOrigin}${DEFAULT_OG_COVER_PATH}`;
  }
  if (/^https?:\/\//i.test(clean)) {
    return clean;
  }
  return `${cleanOrigin}${clean.startsWith("/") ? clean : `/${clean}`}`;
}

export function getShopCategoryLabelForSeo(category?: ShopCategory): string {
  switch (category) {
    case "physical":
      return "Physical Product";
    case "smm":
      return "SMM Service";
    case "cyber_pack":
      return "Cyber Pack";
    case "on_demand":
      return "On-Demand";
    case "digital":
    default:
      return "Digital Product";
  }
}

export function resolveServerShopProductImagePath(item: ShopItem, fallbackCoverPath = DEFAULT_OG_COVER_PATH): string {
  if (item.customImageUrl && !item.customImageUrl.startsWith("data:")) {
    const normalized = normalizeSeoImageField(item.customImageUrl);
    if (normalized) return normalized;
  }
  if (item.imageKey && SHOP_IMAGE_KEY_MAP[item.imageKey]) {
    return SHOP_IMAGE_KEY_MAP[item.imageKey];
  }
  if (SHOP_PRODUCT_ID_MAP[item.id]) {
    return SHOP_PRODUCT_ID_MAP[item.id];
  }
  if (item.category === "cyber_pack") return SHOP_IMAGE_KEY_MAP.cyber_freefire;
  if (item.category === "physical") return SHOP_IMAGE_KEY_MAP.physical;
  if (item.category === "smm") return SHOP_IMAGE_KEY_MAP.smm;
  if (item.category === "on_demand") return SHOP_IMAGE_KEY_MAP.digital;
  if (item.kind === "ticket_entry") {
    return item.spinsGranted > 0 ? SHOP_IMAGE_KEY_MAP.ticket_mega : SHOP_IMAGE_KEY_MAP.ticket_fast;
  }
  if (item.kind === "spin_pack") {
    return item.spinsGranted > 1 ? SHOP_IMAGE_KEY_MAP.spin_bundle : SHOP_IMAGE_KEY_MAP.spin_single;
  }
  return SHOP_IMAGE_KEY_MAP.digital || fallbackCoverPath;
}

function interpolateTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_m, key: string) => vars[key] ?? "");
}

function trimSeoDescription(text: string, maxLen = 165): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export interface ResolvedSeoMetadata {
  path: string;
  routeKind: "home" | "shop" | "product" | "lottery" | "referrals" | "lucky_wheel" | "daily_task" | "chat" | "private";
  title: string;
  description: string;
  keywords: string;
  author: string;
  robots: SeoRobotsDirective;
  canonicalUrl: string;
  siteName: string;
  locale: string;
  themeColor: string;
  ogType: "website" | "product" | "article";
  ogImageUrl: string;
  ogImageAlt: string;
  twitterCard: "summary_large_image" | "summary";
  twitterHandle: string;
  facebookAppId: string;
  googleSiteVerification: string;
  bingSiteVerification: string;
  yandexVerification: string;
  priceAmount?: number;
  priceCurrency?: string;
  availability?: "instock" | "oos";
  jsonLdBlocks: Record<string, unknown>[];
}

export function resolveSeoForRequest(
  rawUrl: string,
  reqOrOrigin: Request | string,
  db: LotteryDatabase,
  overrideConfig?: SeoConfig
): ResolvedSeoMetadata {
  const seo =
    overrideConfig ||
    normalizeSeoConfig(db.settings?.seoConfig, db.settings?.siteName, db.settings?.siteTagline);
  const origin =
    typeof reqOrOrigin === "string"
      ? normalizeCanonicalBaseUrl(reqOrOrigin) || "http://localhost:3000"
      : resolveRequestOrigin(reqOrOrigin, seo);

  const siteName = seo.siteName || db.settings?.siteName || "Lottery Winner";
  const currencySymbol = db.settings?.currencySymbol || "৳";
  const currencyCode = db.settings?.checkoutBrand?.currencyCode || "BDT";
  const rawPathAndQuery = (rawUrl || "/").trim();
  const [rawPathname, rawSearch = ""] = rawPathAndQuery.split("?");
  const pathname = rawPathname || "/";

  const defaultOgPath =
    seo.ogImageUrl ||
    normalizeSeoImageField(db.settings?.checkoutBrand?.logoUrl) ||
    DEFAULT_OG_COVER_PATH;
  const orgLogoUrl = toAbsoluteSeoUrl(
    origin,
    seo.orgLogoUrl || normalizeSeoImageField(db.settings?.checkoutBrand?.logoUrl) || DEFAULT_ORG_LOGO_PATH
  );

  const baseOrganizationJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: siteName,
    url: origin,
    logo: orgLogoUrl,
  };

  const baseWebsiteJsonLd: Record<string, unknown> = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: siteName,
    url: origin,
    potentialAction: {
      "@type": "SearchAction",
      target: `${origin}/shop?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  // Private / Console routes -> noindex
  if (/^\/(?:admin|agent|wallet|profile|my-lottery|support\/rep|install)(?:\/|$)/i.test(pathname)) {
    const label = pathname.startsWith("/admin")
      ? "Admin Console"
      : pathname.startsWith("/agent")
      ? "Agent Portal"
      : pathname.startsWith("/wallet")
      ? "Wallet & Payments"
      : pathname.startsWith("/install")
      ? "Platform Installer"
      : "Member Account";
    return {
      path: pathname,
      routeKind: "private",
      title: `${label}${seo.titleSeparator}${siteName}`,
      description: seo.defaultDescription,
      keywords: seo.defaultKeywords,
      author: seo.author,
      robots: seo.disallowPrivateRoutes ? "noindex, nofollow" : seo.robotsDefault,
      canonicalUrl: `${origin}${pathname}`,
      siteName,
      locale: seo.locale,
      themeColor: seo.themeColor,
      ogType: "website",
      ogImageUrl: toAbsoluteSeoUrl(origin, defaultOgPath),
      ogImageAlt: seo.ogImageAlt,
      twitterCard: seo.twitterCard,
      twitterHandle: seo.twitterHandle,
      facebookAppId: seo.facebookAppId,
      googleSiteVerification: seo.googleSiteVerification,
      bingSiteVerification: seo.bingSiteVerification,
      yandexVerification: seo.yandexVerification,
      jsonLdBlocks: [],
    };
  }

  // Shop product match (/shop/product/:id, /shop/item/:id, /shop/:slug, or /shop?product=...)
  const searchParams = new URLSearchParams(rawSearch);
  const matchShopProd = pathname.match(/^\/(?:shop-panel|shop)\/(?:product|item)\/([^/?#]+)/i);
  const matchShopSlug =
    !matchShopProd && !/^\/(?:shop-panel|shop)\/(?:cart|checkout)(?:\/|$)/i.test(pathname)
      ? pathname.match(/^\/(?:shop-panel|shop)\/([^/?#]+)/i)
      : null;
  const queryProductId = /^\/(?:shop-panel|shop)(?:\/|$)/i.test(pathname)
    ? searchParams.get("product")
    : null;
  const targetProductKey = matchShopProd
    ? decodeURIComponent(matchShopProd[1])
    : matchShopSlug
    ? decodeURIComponent(matchShopSlug[1])
    : queryProductId?.trim() || "";

  if (targetProductKey) {
    const product = (db.shopItems || []).find(
      (item) =>
        item.id === targetProductKey ||
        item.id.toLowerCase() === targetProductKey.toLowerCase()
    );
    if (product) {
      const catLabel = getShopCategoryLabelForSeo(product.category);
      const priceText = String(product.price);
      const vars = {
        name: product.title,
        category: catLabel,
        price: priceText,
        currency: currencySymbol,
        siteName,
      };
      const title =
        interpolateTemplate(seo.productTitleTemplate, vars).trim() ||
        `${product.title} — ${currencySymbol}${priceText}${seo.titleSeparator}${siteName}`;
      const rawDesc =
        product.description && product.description.trim().length >= 30
          ? `${product.description.trim()} (${currencySymbol}${priceText} · ${catLabel})`
          : interpolateTemplate(seo.productDescriptionTemplate, vars);
      const description = trimSeoDescription(rawDesc, 165);
      const imagePath = resolveServerShopProductImagePath(product, defaultOgPath);
      const ogImageUrl = toAbsoluteSeoUrl(origin, imagePath);
      const canonicalUrl = `${origin}/shop/product/${encodeURIComponent(product.id)}`;
      const isProductActive = product.isActive !== false;
      const inStock =
        isProductActive &&
        (product.stock === null || product.stock === undefined || product.stock > 0);
      const jsonLdBlocks: Record<string, unknown>[] = seo.enableJsonLd
        ? [
            {
              "@context": "https://schema.org",
              "@type": "Product",
              name: product.title,
              description,
              image: [ogImageUrl],
              sku: product.id,
              category: catLabel,
              brand: {
                "@type": "Brand",
                name: siteName,
              },
              offers: {
                "@type": "Offer",
                url: canonicalUrl,
                priceCurrency: currencyCode,
                price: String(product.price),
                availability: inStock
                  ? "https://schema.org/InStock"
                  : "https://schema.org/OutOfStock",
                seller: {
                  "@type": "Organization",
                  name: siteName,
                },
              },
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
                { "@type": "ListItem", position: 2, name: "Shop", item: `${origin}/shop` },
                { "@type": "ListItem", position: 3, name: product.title, item: canonicalUrl },
              ],
            },
          ]
        : [];

      return {
        path: `/shop/product/${product.id}`,
        routeKind: "product",
        title,
        description,
        keywords: `${product.title}, ${catLabel}, ${seo.defaultKeywords}`,
        author: seo.author,
        robots: isProductActive ? seo.robotsDefault : "noindex, follow",
        canonicalUrl,
        siteName,
        locale: seo.locale,
        themeColor: seo.themeColor,
        ogType: "product",
        ogImageUrl,
        ogImageAlt: `${product.title} — ${currencySymbol}${priceText}`,
        twitterCard: "summary_large_image",
        twitterHandle: seo.twitterHandle,
        facebookAppId: seo.facebookAppId,
        googleSiteVerification: seo.googleSiteVerification,
        bingSiteVerification: seo.bingSiteVerification,
        yandexVerification: seo.yandexVerification,
        priceAmount: product.price,
        priceCurrency: currencyCode,
        availability: inStock ? "instock" : "oos",
        jsonLdBlocks,
      };
    }
  }

  // Lottery Campaign detail match (/lottery/:slug or /campaign/:slug)
  const matchLottery = pathname.match(/^\/(?:lottery|campaign)\/([^/?#]+)/i);
  if (matchLottery) {
    const slugOrId = decodeURIComponent(matchLottery[1]).toLowerCase();
    const campaign: Lottery | undefined = (db.lotteries || []).find(
      (l) => l.slug.toLowerCase() === slugOrId || l.id.toLowerCase() === slugOrId
    );
    if (campaign) {
      const vars = {
        name: campaign.name,
        prize: String(campaign.prizeAmount),
        fee: String(campaign.entryFee),
        currency: currencySymbol,
        status: campaign.status,
        siteName,
      };
      const title =
        interpolateTemplate(seo.lotteryTitleTemplate, vars).trim() ||
        `${campaign.name}${seo.titleSeparator}${siteName}`;
      const rawDesc =
        campaign.details && campaign.details.trim().length >= 30
          ? `${campaign.details.trim()} · Entry ${currencySymbol}${campaign.entryFee} · Prize ${currencySymbol}${campaign.prizeAmount}`
          : interpolateTemplate(seo.lotteryDescriptionTemplate, vars);
      const description = trimSeoDescription(rawDesc, 165);
      const popupImg = normalizeSeoImageField(db.settings?.popupEvent?.imageUrl);
      const campaignImgPath = popupImg || defaultOgPath;
      const ogImageUrl = toAbsoluteSeoUrl(origin, campaignImgPath);
      const canonicalUrl = `${origin}/lottery/${encodeURIComponent(campaign.slug)}`;

      const jsonLdBlocks: Record<string, unknown>[] = seo.enableJsonLd
        ? [
            {
              "@context": "https://schema.org",
              "@type": "Event",
              name: campaign.name,
              description,
              startDate: campaign.startAt,
              endDate: campaign.endAt,
              eventStatus:
                campaign.status === "refunded"
                  ? "https://schema.org/EventCancelled"
                  : "https://schema.org/EventScheduled",
              image: [ogImageUrl],
              organizer: {
                "@type": "Organization",
                name: siteName,
                url: origin,
              },
              offers: {
                "@type": "Offer",
                url: canonicalUrl,
                price: String(campaign.entryFee),
                priceCurrency: currencyCode,
                availability:
                  campaign.status === "active"
                    ? "https://schema.org/InStock"
                    : "https://schema.org/SoldOut",
              },
            },
            {
              "@context": "https://schema.org",
              "@type": "BreadcrumbList",
              itemListElement: [
                { "@type": "ListItem", position: 1, name: "Home", item: `${origin}/` },
                { "@type": "ListItem", position: 2, name: campaign.name, item: canonicalUrl },
              ],
            },
          ]
        : [];

      return {
        path: `/lottery/${campaign.slug}`,
        routeKind: "lottery",
        title,
        description,
        keywords: `${campaign.name}, ${campaign.category}, ${seo.defaultKeywords}`,
        author: seo.author,
        robots: seo.robotsDefault,
        canonicalUrl,
        siteName,
        locale: seo.locale,
        themeColor: seo.themeColor,
        ogType: "website",
        ogImageUrl,
        ogImageAlt: `${campaign.name} — Win ${currencySymbol}${campaign.prizeAmount}`,
        twitterCard: "summary_large_image",
        twitterHandle: seo.twitterHandle,
        facebookAppId: seo.facebookAppId,
        googleSiteVerification: seo.googleSiteVerification,
        bingSiteVerification: seo.bingSiteVerification,
        yandexVerification: seo.yandexVerification,
        jsonLdBlocks,
      };
    }
  }

  // Standard public routes
  let pageKey: SeoPageKey = "home";
  let canonicalPath = "/";
  if (/^\/(?:shop-panel|shop)(?:\/|$)/i.test(pathname)) {
    pageKey = "shop";
    canonicalPath = "/shop";
  } else if (/^\/(?:referrals|profile\/referrals)(?:\/|$)/i.test(pathname)) {
    pageKey = "referrals";
    canonicalPath = "/referrals";
  } else if (/^\/lucky-wheel(?:\/|$)/i.test(pathname)) {
    pageKey = "lucky_wheel";
    canonicalPath = "/lucky-wheel";
  } else if (/^\/daily-task(?:\/|$)/i.test(pathname)) {
    pageKey = "daily_task";
    canonicalPath = "/daily-task";
  } else if (/^\/chat(?:\/|$)/i.test(pathname)) {
    pageKey = "chat";
    canonicalPath = "/chat";
  }

  const ov = seo.pageOverrides[pageKey];
  const title = ov?.title?.trim() || seo.defaultTitle;
  const description = trimSeoDescription(ov?.description?.trim() || seo.defaultDescription, 175);
  const keywords = ov?.keywords?.trim() || seo.defaultKeywords;
  const pageOgPath =
    ov?.ogImageUrl ||
    (pageKey === "shop" ? SHOP_IMAGE_KEY_MAP.digital : defaultOgPath) ||
    defaultOgPath;
  const ogImageUrl = toAbsoluteSeoUrl(origin, pageOgPath);
  const canonicalUrl = `${origin}${canonicalPath}`;
  const robots = ov?.robots || seo.robotsDefault;

  const jsonLdBlocks: Record<string, unknown>[] = [];
  if (seo.enableJsonLd) {
    jsonLdBlocks.push(baseOrganizationJsonLd, baseWebsiteJsonLd);
    if (pageKey === "shop") {
      const topProducts = (db.shopItems || [])
        .filter((item) => item.isActive !== false)
        .slice(0, 8)
        .map((item, idx) => ({
          "@type": "ListItem",
          position: idx + 1,
          url: `${origin}/shop/product/${encodeURIComponent(item.id)}`,
          name: item.title,
        }));
      jsonLdBlocks.push({
        "@context": "https://schema.org",
        "@type": "CollectionPage",
        name: title,
        description,
        url: canonicalUrl,
        mainEntity: {
          "@type": "ItemList",
          itemListElement: topProducts,
        },
      });
    }
  }

  return {
    path: canonicalPath,
    routeKind: pageKey,
    title,
    description,
    keywords,
    author: seo.author,
    robots,
    canonicalUrl,
    siteName,
    locale: seo.locale,
    themeColor: seo.themeColor,
    ogType: "website",
    ogImageUrl,
    ogImageAlt: seo.ogImageAlt || title,
    twitterCard: seo.twitterCard,
    twitterHandle: seo.twitterHandle,
    facebookAppId: seo.facebookAppId,
    googleSiteVerification: seo.googleSiteVerification,
    bingSiteVerification: seo.bingSiteVerification,
    yandexVerification: seo.yandexVerification,
    jsonLdBlocks,
  };
}

export function escapeHtmlAttr(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

export function escapeHtmlText(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

function safeJsonLdStringify(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}

export function buildSeoHeadTags(meta: ResolvedSeoMetadata): string {
  const lines: string[] = [
    `<title>${escapeHtmlText(meta.title)}</title>`,
    `<meta name="description" content="${escapeHtmlAttr(meta.description)}" />`,
  ];

  if (meta.keywords) {
    lines.push(`<meta name="keywords" content="${escapeHtmlAttr(meta.keywords)}" />`);
  }
  if (meta.author) {
    lines.push(`<meta name="author" content="${escapeHtmlAttr(meta.author)}" />`);
  }
  lines.push(`<meta name="robots" content="${escapeHtmlAttr(meta.robots)}" />`);
  lines.push(`<link rel="canonical" href="${escapeHtmlAttr(meta.canonicalUrl)}" />`);

  // Search engine verifications
  if (meta.googleSiteVerification) {
    lines.push(
      `<meta name="google-site-verification" content="${escapeHtmlAttr(meta.googleSiteVerification)}" />`
    );
  }
  if (meta.bingSiteVerification) {
    lines.push(`<meta name="msvalidate.01" content="${escapeHtmlAttr(meta.bingSiteVerification)}" />`);
  }
  if (meta.yandexVerification) {
    lines.push(`<meta name="yandex-verification" content="${escapeHtmlAttr(meta.yandexVerification)}" />`);
  }

  // OpenGraph (Facebook, WhatsApp, Telegram, Discord, LinkedIn)
  lines.push(`<meta property="og:site_name" content="${escapeHtmlAttr(meta.siteName)}" />`);
  lines.push(`<meta property="og:locale" content="${escapeHtmlAttr(meta.locale)}" />`);
  lines.push(`<meta property="og:type" content="${escapeHtmlAttr(meta.ogType)}" />`);
  lines.push(`<meta property="og:url" content="${escapeHtmlAttr(meta.canonicalUrl)}" />`);
  lines.push(`<meta property="og:title" content="${escapeHtmlAttr(meta.title)}" />`);
  lines.push(`<meta property="og:description" content="${escapeHtmlAttr(meta.description)}" />`);
  lines.push(`<meta property="og:image" content="${escapeHtmlAttr(meta.ogImageUrl)}" />`);
  lines.push(`<meta property="og:image:secure_url" content="${escapeHtmlAttr(meta.ogImageUrl)}" />`);
  lines.push(`<meta property="og:image:width" content="1200" />`);
  lines.push(`<meta property="og:image:height" content="630" />`);
  lines.push(`<meta property="og:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt)}" />`);
  if (meta.facebookAppId) {
    lines.push(`<meta property="fb:app_id" content="${escapeHtmlAttr(meta.facebookAppId)}" />`);
  }

  // Product OpenGraph attributes when on a shop product page
  if (meta.ogType === "product" && typeof meta.priceAmount === "number") {
    lines.push(`<meta property="product:price:amount" content="${escapeHtmlAttr(String(meta.priceAmount))}" />`);
    lines.push(
      `<meta property="product:price:currency" content="${escapeHtmlAttr(meta.priceCurrency || "BDT")}" />`
    );
    if (meta.availability) {
      lines.push(`<meta property="product:availability" content="${escapeHtmlAttr(meta.availability)}" />`);
    }
  }

  // Twitter / X Card
  lines.push(`<meta name="twitter:card" content="${escapeHtmlAttr(meta.twitterCard)}" />`);
  lines.push(`<meta name="twitter:title" content="${escapeHtmlAttr(meta.title)}" />`);
  lines.push(`<meta name="twitter:description" content="${escapeHtmlAttr(meta.description)}" />`);
  lines.push(`<meta name="twitter:image" content="${escapeHtmlAttr(meta.ogImageUrl)}" />`);
  lines.push(`<meta name="twitter:image:alt" content="${escapeHtmlAttr(meta.ogImageAlt)}" />`);
  if (meta.twitterHandle) {
    const handle = meta.twitterHandle.startsWith("@") ? meta.twitterHandle : `@${meta.twitterHandle}`;
    lines.push(`<meta name="twitter:site" content="${escapeHtmlAttr(handle)}" />`);
  }

  // Structured Data JSON-LD
  if (meta.jsonLdBlocks.length > 0) {
    const payload = meta.jsonLdBlocks.length === 1 ? meta.jsonLdBlocks[0] : meta.jsonLdBlocks;
    lines.push(
      `<script id="lw-seo-jsonld" type="application/ld+json">${safeJsonLdStringify(payload)}</script>`
    );
  }

  return lines.join("\n    ");
}

export function injectSeoIntoHtml(html: string, meta: ResolvedSeoMetadata): string {
  // Strip existing SEO/OG/Twitter/Canonical/Verification tags so there are never duplicate tags
  let cleaned = html
    .replace(/<title\b[^>]*>[\s\S]*?<\/title>\s*/gi, "")
    .replace(
      /<meta\b[^>]*\b(?:name|property)\s*=\s*["'](?:description|keywords|author|robots|google-site-verification|msvalidate\.01|yandex-verification|og:[^"']+|twitter:[^"']+|product:[^"']+|fb:app_id)["'][^>]*\/?>\s*/gi,
      ""
    )
    .replace(/<link\b[^>]*\brel\s*=\s*["']canonical["'][^>]*\/?>\s*/gi, "")
    .replace(/<script\b[^>]*id\s*=\s*["']lw-seo-jsonld["'][^>]*>[\s\S]*?<\/script>\s*/gi, "");

  const seoBlock = buildSeoHeadTags(meta);
  if (/<head\b[^>]*>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<head\b([^>]*)>/i, `<head$1>\n    ${seoBlock}`);
  } else if (/<\/head>/i.test(cleaned)) {
    cleaned = cleaned.replace(/<\/head>/i, `    ${seoBlock}\n  </head>`);
  }
  return cleaned;
}

function escapeXml(value: string): string {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function buildRobotsTxt(origin: string, seo: SeoConfig): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (!seo.enableRobotsTxt) {
    return `User-agent: *\nAllow: /\n`;
  }
  const lines = [
    `User-agent: *`,
    `Allow: /`,
    `Allow: /shop`,
    `Allow: /shop/product/`,
    `Allow: /lottery/`,
  ];
  if (seo.disallowPrivateRoutes) {
    lines.push(
      `Disallow: /admin`,
      `Disallow: /agent`,
      `Disallow: /wallet`,
      `Disallow: /profile`,
      `Disallow: /install`,
      `Disallow: /api/`
    );
  }
  if (seo.enableSitemap) {
    lines.push(``, `Sitemap: ${cleanOrigin}/sitemap.xml`);
  }
  return `${lines.join("\n")}\n`;
}

export function buildSitemapXml(origin: string, db: LotteryDatabase, seo: SeoConfig): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const nowIso = new Date().toISOString();

  interface UrlEntry {
    loc: string;
    lastmod: string;
    changefreq: string;
    priority: string;
    imageLoc?: string;
    imageTitle?: string;
  }

  const entries: UrlEntry[] = [
    {
      loc: `${cleanOrigin}/`,
      lastmod: seo.updatedAt || nowIso,
      changefreq: "daily",
      priority: "1.0",
      imageLoc: toAbsoluteSeoUrl(cleanOrigin, seo.ogImageUrl || DEFAULT_OG_COVER_PATH),
      imageTitle: seo.siteName || "Lottery Winner",
    },
    {
      loc: `${cleanOrigin}/shop`,
      lastmod: seo.updatedAt || nowIso,
      changefreq: "daily",
      priority: "0.9",
    },
    {
      loc: `${cleanOrigin}/referrals`,
      lastmod: seo.updatedAt || nowIso,
      changefreq: "weekly",
      priority: "0.7",
    },
    {
      loc: `${cleanOrigin}/lucky-wheel`,
      lastmod: seo.updatedAt || nowIso,
      changefreq: "weekly",
      priority: "0.7",
    },
    {
      loc: `${cleanOrigin}/daily-task`,
      lastmod: seo.updatedAt || nowIso,
      changefreq: "daily",
      priority: "0.8",
    },
    {
      loc: `${cleanOrigin}/chat`,
      lastmod: seo.updatedAt || nowIso,
      changefreq: "daily",
      priority: "0.6",
    },
  ];

  for (const item of db.shopItems || []) {
    if (item.isActive === false) continue;
    const imgPath = resolveServerShopProductImagePath(item, seo.ogImageUrl || DEFAULT_OG_COVER_PATH);
    entries.push({
      loc: `${cleanOrigin}/shop/product/${encodeURIComponent(item.id)}`,
      lastmod: item.updatedAt || item.submittedAt || nowIso,
      changefreq: "daily",
      priority: "0.85",
      imageLoc: toAbsoluteSeoUrl(cleanOrigin, imgPath),
      imageTitle: item.title,
    });
  }

  for (const lot of db.lotteries || []) {
    entries.push({
      loc: `${cleanOrigin}/lottery/${encodeURIComponent(lot.slug)}`,
      lastmod: lot.updatedAt || lot.createdAt || nowIso,
      changefreq: lot.status === "active" ? "hourly" : "weekly",
      priority: lot.status === "active" ? "0.9" : "0.5",
    });
  }

  const body = entries
    .map((entry) => {
      const imgTag = entry.imageLoc
        ? `\n    <image:image>\n      <image:loc>${escapeXml(entry.imageLoc)}</image:loc>${
            entry.imageTitle
              ? `\n      <image:title>${escapeXml(entry.imageTitle)}</image:title>`
              : ""
          }\n    </image:image>`
        : "";
      return `  <url>\n    <loc>${escapeXml(entry.loc)}</loc>\n    <lastmod>${escapeXml(
        entry.lastmod
      )}</lastmod>\n    <changefreq>${escapeXml(entry.changefreq)}</changefreq>\n    <priority>${escapeXml(
        entry.priority
      )}</priority>${imgTag}\n  </url>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"\n        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`;
}

export function computeSeoAudit(seo: SeoConfig, db: LotteryDatabase, origin: string): SeoAuditResult {
  const cleanOrigin = origin.replace(/\/+$/, "");
  const activeProducts = (db.shopItems || []).filter((i) => i.isActive !== false).length;
  const lotteriesCount = (db.lotteries || []).length;

  const checks: SeoAuditCheck[] = [
    {
      id: "og_image",
      label: "Social Share Cover Photo (OG & Twitter Image)",
      status: Boolean(seo.ogImageUrl && !seo.ogImageUrl.startsWith("data:")) ? "pass" : "warn",
      detail: seo.ogImageUrl
        ? `Active share cover: ${seo.ogImageUrl}`
        : "Upload a 1200×630 share photo so WhatsApp/Facebook/Telegram previews look crisp.",
      weight: 20,
    },
    {
      id: "title_len",
      label: "Default Title Tag Optimization (30–70 chars)",
      status:
        seo.defaultTitle.trim().length >= 25 && seo.defaultTitle.trim().length <= 80 ? "pass" : "warn",
      detail: `Current length: ${seo.defaultTitle.trim().length} characters`,
      weight: 15,
    },
    {
      id: "desc_len",
      label: "Meta Description Optimization (80–165 chars)",
      status:
        seo.defaultDescription.trim().length >= 70 && seo.defaultDescription.trim().length <= 180
          ? "pass"
          : "warn",
      detail: `Current length: ${seo.defaultDescription.trim().length} characters`,
      weight: 15,
    },
    {
      id: "keywords",
      label: "Target Ranking Keywords Configured",
      status: seo.defaultKeywords.split(",").filter((k) => k.trim()).length >= 4 ? "pass" : "warn",
      detail: `${seo.defaultKeywords.split(",").filter((k) => k.trim()).length} keyword phrases configured`,
      weight: 10,
    },
    {
      id: "jsonld",
      label: "Schema.org Structured Data (Rich Snippets)",
      status: seo.enableJsonLd ? "pass" : "warn",
      detail: seo.enableJsonLd
        ? "Organization, WebSite, Product Offers, Events & Breadcrumbs enabled"
        : "Enable JSON-LD for Google Rich Results.",
      weight: 15,
    },
    {
      id: "sitemap_robots",
      label: "XML Sitemap & Robots.txt Crawling",
      status: seo.enableSitemap && seo.enableRobotsTxt ? "pass" : "warn",
      detail: `${activeProducts} products + ${lotteriesCount} campaigns indexed automatically`,
      weight: 15,
    },
    {
      id: "canonical_url",
      label: "Production Canonical Domain Lock",
      status: Boolean(seo.canonicalBaseUrl) ? "pass" : "warn",
      detail: seo.canonicalBaseUrl
        ? `Canonical base locked to ${seo.canonicalBaseUrl}`
        : `Auto-detecting from Host (${cleanOrigin}). Set your primary https:// domain for strict canonicalization.`,
      weight: 5,
    },
    {
      id: "search_console",
      label: "Google / Bing Search Console Verification",
      status: Boolean(seo.googleSiteVerification || seo.bingSiteVerification) ? "pass" : "warn",
      detail: seo.googleSiteVerification
        ? "Google Site Verification meta tag active"
        : "Optional: Add your Google Search Console verification code to verify ownership.",
      weight: 5,
    },
  ];

  const score = checks.reduce((sum, ch) => sum + (ch.status === "pass" ? ch.weight : 0), 0);

  return {
    score,
    checks,
    indexedProductsCount: activeProducts,
    indexedLotteriesCount: lotteriesCount,
    sitemapUrl: `${cleanOrigin}/sitemap.xml`,
    robotsUrl: `${cleanOrigin}/robots.txt`,
  };
}
