import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  FileCode,
  Globe,
  Image as ImageIcon,
  Layers,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Share2,
  ShieldCheck,
  Sparkles,
  Upload,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { apiRequest } from "../../lib/api";
import type {
  SeoAuditResult,
  SeoConfig,
  SeoPageKey,
  SeoRobotsDirective,
} from "../../types/lottery";
import { useToast } from "../ToastProvider";

interface AdminSeoWorkspaceProps {
  canEdit: boolean;
  onSaved?: () => void;
}

interface AdminSeoLoadResponse {
  success: boolean;
  origin: string;
  seoConfig: SeoConfig;
  audit: SeoAuditResult;
  sampleLinks: Array<{ label: string; path: string }>;
}

interface PreviewMeta {
  path: string;
  routeKind: string;
  title: string;
  description: string;
  keywords: string;
  robots: string;
  canonicalUrl: string;
  siteName: string;
  ogType: string;
  ogImageUrl: string;
  ogImageAlt: string;
  twitterCard: string;
  priceAmount?: number;
  priceCurrency?: string;
  jsonLdBlocks: Record<string, unknown>[];
}

interface PreviewResponse {
  success: boolean;
  meta: PreviewMeta;
  headTagsHtml: string;
  audit: SeoAuditResult;
}

type SeoSectionTab = "social" | "global" | "pages" | "indexing";

const PAGE_META: Array<{ key: SeoPageKey; label: string; route: string }> = [
  { key: "home", label: "Homepage", route: "/" },
  { key: "shop", label: "Shop Catalog", route: "/shop" },
  { key: "referrals", label: "Referral Program", route: "/referrals" },
  { key: "lucky_wheel", label: "Lucky Wheel", route: "/lucky-wheel" },
  { key: "daily_task", label: "Daily Tasks", route: "/daily-task" },
  { key: "chat", label: "Community Chat", route: "/chat" },
];

const ROBOTS_OPTIONS: Array<{ value: SeoRobotsDirective; label: string }> = [
  { value: "index, follow", label: "Index & Follow Links (Recommended)" },
  { value: "index, nofollow", label: "Index Page Only (No Follow)" },
  { value: "noindex, follow", label: "Hide from Search (Noindex, Follow)" },
  { value: "noindex, nofollow", label: "Block Search Engines (Noindex, Nofollow)" },
];

function readFileAsDataUrl(file: File, maxMb = 4): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > maxMb * 1024 * 1024) {
      reject(new Error(`Image must be smaller than ${maxMb} MB.`));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ""));
    reader.onerror = () => reject(new Error("Could not read image file."));
    reader.readAsDataURL(file);
  });
}

export function AdminSeoWorkspace({ canEdit, onSaved }: AdminSeoWorkspaceProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  const [section, setSection] = useState<SeoSectionTab>("social");
  const [origin, setOrigin] = useState("");
  const [draft, setDraft] = useState<SeoConfig | null>(null);
  const [audit, setAudit] = useState<SeoAuditResult | null>(null);
  const [sampleLinks, setSampleLinks] = useState<Array<{ label: string; path: string }>>([]);

  // Pending image uploads (sent to server -> saved as /api/brand/media/...)
  const [pendingOgDataUrl, setPendingOgDataUrl] = useState<string | null>(null);
  const [pendingOrgLogoDataUrl, setPendingOrgLogoDataUrl] = useState<string | null>(null);

  // Live Crawler & Share Card Preview state
  const [previewPath, setPreviewPath] = useState("/");
  const [previewMeta, setPreviewMeta] = useState<PreviewMeta | null>(null);
  const [previewHeadHtml, setPreviewHeadHtml] = useState("");
  const [showRawHead, setShowRawHead] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const runPreview = useCallback(
    async (targetPath: string, configToTest?: SeoConfig | null, silent = false) => {
      if (!silent) setPreviewing(true);
      try {
        const res = await apiRequest<PreviewResponse>("/api/admin/seo/preview", {
          method: "POST",
          body: {
            path: targetPath || "/",
            seoConfig: configToTest || undefined,
          },
        });
        setPreviewMeta(res.meta);
        setPreviewHeadHtml(res.headTagsHtml || "");
        if (res.audit) setAudit(res.audit);
      } catch (err: unknown) {
        if (!silent) {
          showToast(err instanceof Error ? err.message : "Failed to preview SEO tags.", "error");
        }
      } finally {
        if (!silent) setPreviewing(false);
      }
    },
    [showToast]
  );

  const loadSeo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminSeoLoadResponse>("/api/admin/seo");
      setOrigin(res.origin);
      setDraft(res.seoConfig);
      setAudit(res.audit);
      setSampleLinks(res.sampleLinks || [{ label: "Homepage (/)", path: "/" }]);
      setPendingOgDataUrl(null);
      setPendingOrgLogoDataUrl(null);
      await runPreview("/", res.seoConfig, true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to load SEO settings.", "error");
    } finally {
      setLoading(false);
    }
  }, [runPreview, showToast]);

  useEffect(() => {
    void loadSeo();
  }, [loadSeo]);

  const handleSave = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!draft || !canEdit) return;
    setSaving(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        origin: string;
        seoConfig: SeoConfig;
        audit: SeoAuditResult;
      }>("/api/admin/seo", {
        method: "PUT",
        body: {
          seoConfig: draft,
          ogImageDataUrl: pendingOgDataUrl || undefined,
          orgLogoDataUrl: pendingOrgLogoDataUrl || undefined,
        },
      });
      setDraft(res.seoConfig);
      setOrigin(res.origin);
      setAudit(res.audit);
      setPendingOgDataUrl(null);
      setPendingOrgLogoDataUrl(null);
      await runPreview(previewPath, res.seoConfig, true);
      showToast("Advance SEO & social share metadata saved!", "success");
      onSaved?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to save SEO settings.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleOgFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 4);
      setPendingOgDataUrl(dataUrl);
      showToast("New share cover image staged. Click Save Advance SEO to publish.", "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Invalid image file.", "error");
    }
  };

  const handleOrgLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const dataUrl = await readFileAsDataUrl(file, 3);
      setPendingOrgLogoDataUrl(dataUrl);
      showToast("Organization logo staged. Click Save Advance SEO to publish.", "info");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Invalid image file.", "error");
    }
  };

  const copyText = async (id: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(id);
      showToast(`${label} copied!`, "success");
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      showToast("Could not copy to clipboard.", "error");
    }
  };

  if (loading || !draft) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 flex items-center justify-center gap-3 text-sm text-slate-600">
        <RefreshCw className="w-4 h-4 animate-spin text-amber-600" />
        Loading Advance SEO &amp; Social Share Studio...
      </div>
    );
  }

  const displayOgPreviewSrc =
    pendingOgDataUrl ||
    (previewPath === "/" || previewMeta?.routeKind === "home"
      ? draft.ogImageUrl || "/og-share-cover.jpg"
      : previewMeta?.ogImageUrl || draft.ogImageUrl || "/og-share-cover.jpg");

  const displayOrgLogoSrc = pendingOrgLogoDataUrl || draft.orgLogoUrl || "/pwa-512x512.png";
  const score = audit?.score ?? 0;
  const scoreTone =
    score >= 85
      ? "text-emerald-700 bg-emerald-50 border-emerald-200"
      : score >= 60
      ? "text-amber-700 bg-amber-50 border-amber-200"
      : "text-rose-700 bg-rose-50 border-rose-200";

  return (
    <form onSubmit={handleSave} className="space-y-5">
      {/* Top SEO Performance & Action Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#0D1A36] text-amber-300 flex items-center justify-center shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold text-slate-900">
                  Advance SEO &amp; Social Link Preview Studio
                </h2>
                <span
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold tabular-nums ${scoreTone}`}
                >
                  SEO Score: {score}/100
                </span>
              </div>
              <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
                Server-side HTML Meta, OpenGraph Photo Cards (WhatsApp/Telegram/Facebook/X), Schema.org Rich Snippets &amp; Sitemap XML.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="min-h-[42px] inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.enabled}
                onChange={(e) => setDraft({ ...draft, enabled: e.target.checked })}
              />
              SEO Engine Active
            </label>
            <button
              type="submit"
              disabled={saving || !canEdit}
              className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#0D1A36] hover:bg-slate-900 px-5 py-2.5 text-sm font-bold text-amber-300 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              {saving ? "Publishing..." : "Save Advance SEO"}
            </button>
          </div>
        </div>

        {/* Live Indexing Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Indexed Shop Products</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {audit?.indexedProductsCount ?? 0}
              </p>
            </div>
            <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-medium text-slate-500">Indexed Lotteries</p>
              <p className="text-lg font-bold text-slate-900 tabular-nums">
                {audit?.indexedLotteriesCount ?? 0}
              </p>
            </div>
            <Layers className="w-4 h-4 text-indigo-600 shrink-0" />
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Dynamic Sitemap</p>
              <p className="text-xs font-mono font-semibold text-slate-800 truncate">/sitemap.xml</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void copyText("sitemap", audit?.sitemapUrl || `${origin}/sitemap.xml`, "Sitemap URL")
                }
                aria-label="Copy sitemap URL"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                {copiedId === "sitemap" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open sitemap.xml"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 flex items-center justify-between gap-2 min-w-0">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500">Crawler Rules</p>
              <p className="text-xs font-mono font-semibold text-slate-800 truncate">/robots.txt</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() =>
                  void copyText("robots", audit?.robotsUrl || `${origin}/robots.txt`, "Robots URL")
                }
                aria-label="Copy robots.txt URL"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700 cursor-pointer"
              >
                {copiedId === "robots" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Open robots.txt"
                className="w-8 h-8 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 flex items-center justify-center text-slate-700"
              >
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-1 border-t border-slate-100">
          {(
            [
              { id: "social", label: "Social Share Photo & Live Preview", icon: Share2 },
              { id: "global", label: "Global SEO & Templates", icon: Search },
              { id: "pages", label: "Per-Page Overrides", icon: FileCode },
              { id: "indexing", label: "Schema, Verification & Audit", icon: ShieldCheck },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`min-h-[40px] inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? "bg-[#0D1A36] text-amber-300"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* SECTION 1: SOCIAL SHARE PHOTO & LIVE CRAWLER PREVIEW */}
      {section === "social" && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          {/* Left Column: Social Share Cover & Logo Settings */}
          <div className="xl:col-span-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-amber-600" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Social Share Cover Image (OG Photo)
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPendingOgDataUrl(null);
                  setDraft({ ...draft, ogImageUrl: "/og-share-cover.jpg" });
                }}
                className="text-xs font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Default Cover
              </button>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-950 overflow-hidden aspect-[16/9] relative">
              <img
                src={pendingOgDataUrl || draft.ogImageUrl || "/og-share-cover.jpg"}
                alt={draft.ogImageAlt || "Social Share Preview"}
                className="w-full h-full object-cover"
              />
              <span className="absolute bottom-2.5 left-2.5 rounded-md bg-slate-950/80 border border-white/15 px-2 py-1 text-[11px] font-mono text-amber-300">
                1200 × 630 Recommended
              </span>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 px-3.5 py-2 text-xs font-bold text-amber-900 cursor-pointer">
                <Upload className="w-3.5 h-3.5" />
                Upload Share Photo
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleOgFileChange}
                  className="hidden"
                />
              </label>
              <button
                type="button"
                onClick={() => void runPreview(previewPath, draft)}
                disabled={previewing}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" />
                Refresh Preview
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                OG Image Path or HTTPS URL
              </label>
              <input
                type="text"
                value={draft.ogImageUrl}
                onChange={(e) => setDraft({ ...draft, ogImageUrl: e.target.value })}
                placeholder="/og-share-cover.jpg or https://..."
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Shop product links automatically show each product&apos;s own high-res photo! Other links use this cover photo.
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                OG Image Alt Text (Accessibility &amp; Image SEO)
              </label>
              <input
                type="text"
                value={draft.ogImageAlt}
                onChange={(e) => setDraft({ ...draft, ogImageAlt: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Twitter / X Card Size
                </label>
                <select
                  value={draft.twitterCard}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      twitterCard: e.target.value === "summary" ? "summary" : "summary_large_image",
                    })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-semibold bg-white"
                >
                  <option value="summary_large_image">Large Photo Card (Recommended)</option>
                  <option value="summary">Compact Square Card</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Schema Brand Logo
                </label>
                <div className="flex items-center gap-2">
                  <img
                    src={displayOrgLogoSrc}
                    alt="Org Logo"
                    className="w-10 h-10 rounded-lg border border-slate-200 object-cover bg-slate-900 shrink-0"
                  />
                  <label className="flex-1 min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-2 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap">
                    <Upload className="w-3.5 h-3.5" />
                    Upload Logo
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleOrgLogoFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Live Link Share & Search Result Simulator */}
          <div className="xl:col-span-7 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Live Link Share &amp; Search Preview Tester
                </h3>
                <p className="text-xs text-slate-500">
                  Test how any page, product, or lottery link looks when shared on WhatsApp, Telegram, Facebook, or Google.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowRawHead((v) => !v)}
                className="min-h-[36px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer whitespace-nowrap self-start"
              >
                <Code2 className="w-3.5 h-3.5" />
                {showRawHead ? "Hide HTML Tags" : "Inspect Meta & JSON-LD"}
              </button>
            </div>

            {/* Link Input & Sample Chips */}
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={previewPath}
                onChange={(e) => setPreviewPath(e.target.value)}
                placeholder="/ or /shop/product/shop_dig_canva"
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => void runPreview(previewPath, draft)}
                disabled={previewing}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-amber-400 hover:bg-amber-300 px-4 py-2 text-xs font-bold text-slate-950 cursor-pointer whitespace-nowrap"
              >
                {previewing ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                Test Link Preview
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {sampleLinks.map((lnk) => (
                <button
                  key={lnk.path}
                  type="button"
                  onClick={() => {
                    setPreviewPath(lnk.path);
                    void runPreview(lnk.path, draft);
                  }}
                  className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${
                    previewPath === lnk.path
                      ? "border-amber-400 bg-amber-50 text-amber-900 font-semibold"
                      : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {lnk.label}
                </button>
              ))}
            </div>

            {previewMeta && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
                {/* WhatsApp / Telegram Share Bubble Preview */}
                <div className="rounded-xl border border-emerald-200/80 bg-[#E7F8EE] p-3.5 space-y-2">
                  <p className="text-[11px] font-bold text-emerald-900">
                    WhatsApp / Telegram / Messenger Preview
                  </p>
                  <div className="rounded-xl bg-white border border-emerald-200 overflow-hidden shadow-xs">
                    <div className="aspect-[16/9] bg-slate-900 overflow-hidden">
                      <img
                        src={
                          pendingOgDataUrl && previewMeta.routeKind === "home"
                            ? pendingOgDataUrl
                            : displayOgPreviewSrc
                        }
                        alt={previewMeta.ogImageAlt}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <p className="text-[11px] font-mono text-emerald-700 truncate">
                        {previewMeta.canonicalUrl}
                      </p>
                      <p className="text-xs font-bold text-slate-900 line-clamp-2">
                        {previewMeta.title}
                      </p>
                      <p className="text-[11px] text-slate-600 line-clamp-2">
                        {previewMeta.description}
                      </p>
                      {typeof previewMeta.priceAmount === "number" && (
                        <p className="text-[11px] font-bold text-amber-700 pt-0.5 tabular-nums">
                          Price: {previewMeta.priceCurrency || "BDT"} {previewMeta.priceAmount}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                {/* Google SERP Snippet + Facebook/X Card */}
                <div className="space-y-3">
                  <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-1.5">
                    <p className="text-[11px] font-bold text-slate-500">
                      Google Search Result Snippet
                    </p>
                    <p className="text-[11px] text-slate-600 truncate font-mono">
                      {previewMeta.canonicalUrl}
                    </p>
                    <p className="text-sm font-semibold text-[#1A0DAB] leading-snug line-clamp-2">
                      {previewMeta.title}
                    </p>
                    <p className="text-xs text-slate-700 leading-relaxed line-clamp-3">
                      {previewMeta.description}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                        robots: {previewMeta.robots}
                      </span>
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                        og:type: {previewMeta.ogType}
                      </span>
                      <span className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600">
                        schema: {previewMeta.jsonLdBlocks.length} blocks
                      </span>
                    </div>
                  </div>

                  {/* X / Facebook Compact Meta Summary */}
                  <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                    <p className="text-[11px] font-bold text-slate-500">
                      Facebook &amp; X (Twitter) Crawler Summary
                    </p>
                    <div className="flex items-center gap-3">
                      <img
                        src={
                          pendingOgDataUrl && previewMeta.routeKind === "home"
                            ? pendingOgDataUrl
                            : displayOgPreviewSrc
                        }
                        alt="OG Thumb"
                        className="w-20 h-14 rounded-lg object-cover border border-slate-200 shrink-0 bg-slate-900"
                      />
                      <div className="min-w-0">
                        <p className="text-[11px] font-mono text-slate-500 uppercase truncate">
                          {previewMeta.siteName} · {previewMeta.twitterCard}
                        </p>
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {previewMeta.title}
                        </p>
                        <p className="text-[11px] text-slate-600 line-clamp-2">
                          {previewMeta.description}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {showRawHead && previewHeadHtml && (
              <div className="space-y-1.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Server-Injected &lt;head&gt; Tags for {previewPath}
                  </span>
                  <button
                    type="button"
                    onClick={() => void copyText("raw-head", previewHeadHtml, "Generated Head HTML")}
                    className="text-xs font-semibold text-amber-700 hover:underline cursor-pointer"
                  >
                    Copy HTML
                  </button>
                </div>
                <pre className="max-h-64 overflow-auto rounded-xl bg-slate-950 p-3.5 text-[11px] font-mono text-emerald-300 leading-relaxed">
                  {previewHeadHtml}
                </pre>
              </div>
            )}
          </div>
        </div>
      )}

      {/* SECTION 2: GLOBAL SEO & DYNAMIC TEMPLATES */}
      {section === "global" && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Global Meta Tags &amp; Ranking Keywords
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  SEO Site Name
                </label>
                <input
                  type="text"
                  value={draft.siteName}
                  onChange={(e) => setDraft({ ...draft, siteName: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Canonical Production Domain (Optional)
                </label>
                <input
                  type="url"
                  value={draft.canonicalBaseUrl}
                  onChange={(e) => setDraft({ ...draft, canonicalBaseUrl: e.target.value })}
                  placeholder="https://yourdomain.com (auto if blank)"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">Default Meta Title</label>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {draft.defaultTitle.length}/70 chars
                </span>
              </div>
              <input
                type="text"
                value={draft.defaultTitle}
                onChange={(e) => setDraft({ ...draft, defaultTitle: e.target.value })}
                className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold text-slate-700">
                  Default Meta Description
                </label>
                <span className="text-[11px] font-mono tabular-nums text-slate-500">
                  {draft.defaultDescription.length}/165 chars
                </span>
              </div>
              <textarea
                rows={3}
                value={draft.defaultDescription}
                onChange={(e) => setDraft({ ...draft, defaultDescription: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Target Search Keywords (Comma-separated)
              </label>
              <textarea
                rows={2}
                value={draft.defaultKeywords}
                onChange={(e) => setDraft({ ...draft, defaultKeywords: e.target.value })}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Author / Brand
                </label>
                <input
                  type="text"
                  value={draft.author}
                  onChange={(e) => setDraft({ ...draft, author: e.target.value })}
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Locale
                </label>
                <input
                  type="text"
                  value={draft.locale}
                  onChange={(e) => setDraft({ ...draft, locale: e.target.value })}
                  placeholder="en_US or bn_BD"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Default Robots
                </label>
                <select
                  value={draft.robotsDefault}
                  onChange={(e) =>
                    setDraft({ ...draft, robotsDefault: e.target.value as SeoRobotsDirective })
                  }
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  {ROBOTS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Dynamic Auto-SEO Templates */}
          <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Dynamic Product &amp; Lottery SEO Templates
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Every shared product link (<code className="font-mono">/shop/product/:id</code>) and campaign link (<code className="font-mono">/lottery/:slug</code>) automatically injects its photo, price &amp; Schema Offer using these templates.
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Shop Product Auto-SEO</span>
                <div className="flex flex-wrap gap-1">
                  {["{name}", "{category}", "{price}", "{currency}", "{siteName}"].map((tok) => (
                    <span
                      key={tok}
                      className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600"
                    >
                      {tok}
                    </span>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Title Pattern
                </label>
                <input
                  type="text"
                  value={draft.productTitleTemplate}
                  onChange={(e) => setDraft({ ...draft, productTitleTemplate: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Product Fallback Description Pattern
                </label>
                <textarea
                  rows={2}
                  value={draft.productDescriptionTemplate}
                  onChange={(e) =>
                    setDraft({ ...draft, productDescriptionTemplate: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Lottery Campaign Auto-SEO</span>
                <div className="flex flex-wrap gap-1">
                  {["{name}", "{prize}", "{fee}", "{currency}", "{status}", "{siteName}"].map(
                    (tok) => (
                      <span
                        key={tok}
                        className="rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-600"
                      >
                        {tok}
                      </span>
                    )
                  )}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lottery Title Pattern
                </label>
                <input
                  type="text"
                  value={draft.lotteryTitleTemplate}
                  onChange={(e) => setDraft({ ...draft, lotteryTitleTemplate: e.target.value })}
                  className="w-full min-h-[40px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Lottery Fallback Description Pattern
                </label>
                <textarea
                  rows={2}
                  value={draft.lotteryDescriptionTemplate}
                  onChange={(e) =>
                    setDraft({ ...draft, lotteryDescriptionTemplate: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SECTION 3: PER-PAGE OVERRIDES */}
      {section === "pages" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {PAGE_META.map(({ key, label, route }) => {
            const ov = draft.pageOverrides[key];
            const updatePage = (patch: Partial<typeof ov>) =>
              setDraft({
                ...draft,
                pageOverrides: {
                  ...draft.pageOverrides,
                  [key]: { ...ov, ...patch },
                },
              });
            return (
              <div
                key={key}
                className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                  <div>
                    <h4 className="text-sm font-bold text-slate-900">{label}</h4>
                    <p className="text-[11px] font-mono text-slate-500">{route}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setPreviewPath(route);
                      setSection("social");
                      void runPreview(route, draft);
                    }}
                    className="min-h-[34px] inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Preview
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Page Title
                  </label>
                  <input
                    type="text"
                    value={ov.title}
                    onChange={(e) => updatePage({ title: e.target.value })}
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Meta Description
                  </label>
                  <textarea
                    rows={2}
                    value={ov.description}
                    onChange={(e) => updatePage({ description: e.target.value })}
                    className="w-full rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Custom Share Image (Optional)
                    </label>
                    <input
                      type="text"
                      value={ov.ogImageUrl}
                      onChange={(e) => updatePage({ ogImageUrl: e.target.value })}
                      placeholder="Uses default OG image if blank"
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Robots Directive
                    </label>
                    <select
                      value={ov.robots}
                      onChange={(e) =>
                        updatePage({ robots: e.target.value as SeoRobotsDirective })
                      }
                      className="w-full min-h-[38px] rounded-xl border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                    >
                      {ROBOTS_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.value}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Keywords
                  </label>
                  <input
                    type="text"
                    value={ov.keywords}
                    onChange={(e) => updatePage({ keywords: e.target.value })}
                    className="w-full min-h-[38px] rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SECTION 4: INDEXING, SCHEMA & SEARCH CONSOLE VERIFICATION */}
      {section === "indexing" && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Crawler Directives &amp; Search Console Verification
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enableJsonLd}
                  onChange={(e) => setDraft({ ...draft, enableJsonLd: e.target.checked })}
                />
                Schema.org JSON-LD Rich Snippets
              </label>

              <label className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enableSitemap}
                  onChange={(e) => setDraft({ ...draft, enableSitemap: e.target.checked })}
                />
                Dynamic XML Sitemap (/sitemap.xml)
              </label>

              <label className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.enableRobotsTxt}
                  onChange={(e) => setDraft({ ...draft, enableRobotsTxt: e.target.checked })}
                />
                Serve Crawler /robots.txt
              </label>

              <label className="min-h-[48px] rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.disallowPrivateRoutes}
                  onChange={(e) =>
                    setDraft({ ...draft, disallowPrivateRoutes: e.target.checked })
                  }
                />
                Noindex Admin, Agent &amp; Wallet Routes
              </label>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Google Search Console Verification Code
                </label>
                <input
                  type="text"
                  value={draft.googleSiteVerification}
                  onChange={(e) =>
                    setDraft({ ...draft, googleSiteVerification: e.target.value })
                  }
                  placeholder="Paste content token (e.g. abc123xyz...)"
                  className="w-full min-h-[42px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Bing Webmaster Code (msvalidate.01)
                  </label>
                  <input
                    type="text"
                    value={draft.bingSiteVerification}
                    onChange={(e) =>
                      setDraft({ ...draft, bingSiteVerification: e.target.value })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Yandex Verification Code
                  </label>
                  <input
                    type="text"
                    value={draft.yandexVerification}
                    onChange={(e) =>
                      setDraft({ ...draft, yandexVerification: e.target.value })
                    }
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    X / Twitter @Handle
                  </label>
                  <input
                    type="text"
                    value={draft.twitterHandle}
                    onChange={(e) => setDraft({ ...draft, twitterHandle: e.target.value })}
                    placeholder="@lotterywinner"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Facebook App ID (Optional)
                  </label>
                  <input
                    type="text"
                    value={draft.facebookAppId}
                    onChange={(e) => setDraft({ ...draft, facebookAppId: e.target.value })}
                    placeholder="Numeric fb:app_id"
                    className="w-full min-h-[40px] rounded-xl border border-slate-300 px-3 py-2 text-xs font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Live SEO Audit Checklist */}
          <div className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-4 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Real-Time SEO Ranking Audit
                </h3>
                <p className="text-xs text-slate-500">
                  Evaluates live meta completeness, share media, structured data &amp; crawlability.
                </p>
              </div>
              <span
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold tabular-nums ${scoreTone}`}
              >
                {score} / 100
              </span>
            </div>

            <div className="space-y-2.5">
              {(audit?.checks || []).map((check) => (
                <div
                  key={check.id}
                  className={`rounded-xl border p-3 flex items-start gap-2.5 ${
                    check.status === "pass"
                      ? "border-emerald-200/80 bg-emerald-50/40"
                      : "border-amber-200 bg-amber-50/50"
                  }`}
                >
                  {check.status === "pass" ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">{check.label}</p>
                      <span className="text-[11px] font-mono text-slate-500 tabular-nums shrink-0">
                        +{check.weight} pts
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5 break-words">{check.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </form>
  );
}
