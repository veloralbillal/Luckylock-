import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Share2,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";
import { useState } from "react";
import { triggerApkDownload } from "../components/AndroidAppShowcase";
import { useToast } from "../components/ToastProvider";
import { usePWAInstall } from "../lib/nativeNotifications";
import type { PublicOverviewResponse } from "../types/lottery";

interface AndroidAppPageProps {
  overview: PublicOverviewResponse;
  onBackHome: () => void;
}

export function AndroidAppPage({ overview, onBackHome }: AndroidAppPageProps) {
  const { showToast } = useToast();
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [copied, setCopied] = useState(false);

  const config = overview.settings.androidApp;
  const siteName = overview.settings.siteName || "Lottery Winner";
  const appName = config?.appName || siteName;
  const versionName = config?.versionName || "v1.0.0";
  const sizeLabel = config?.fileSizeLabel || "14.8 MB";
  const minAndroid = config?.minAndroidVersion || "Android 7.0+";
  const packageName = config?.packageName || "com.lotterywinner.app";
  const downloads = config?.downloadCount || 0;

  const showAgent = config?.agentEnabled !== false;
  const agentName = config?.agentAppName || `${siteName} Agent`;
  const agentVersion = config?.agentVersionName || "v1.0.0";
  const agentSize = config?.agentFileSizeLabel || "12.4 MB";
  const agentMinAndroid = config?.agentMinAndroidVersion || "Android 7.0+";
  const agentPackageName = config?.agentPackageName || "com.lotterywinner.agent";
  const agentDownloads = config?.agentDownloadCount || 0;

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/app` : "/app";

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      showToast("App download link copied!", "success");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("Copy failed. Please copy the browser URL.", "error");
    }
  };

  const handleShare = async () => {
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({
          title: `${appName} Android Apps`,
          text: `Download ${appName} Official & Agent Android APK`,
          url: shareUrl,
        });
        return;
      } catch {
        // User cancelled or share unavailable
      }
    }
    void handleCopyLink();
  };

  return (
    <div className="min-h-screen bg-[#050C20] text-white">
      {/* Compact Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#050C20]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[38px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-200 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>

          <span className="text-xs sm:text-sm font-extrabold text-white truncate">
            {appName} Android APKs
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="min-h-[34px] px-3 py-1 rounded-full border border-white/15 bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-amber-300" />
              )}
              <span>{copied ? "Copied" : "Copy Link"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleShare()}
              className="min-h-[34px] px-3 py-1 rounded-full border border-white/15 bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden sm:inline">Share</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* Compact Intro */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 pb-4 border-b border-white/10">
          <div>
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
              {config?.headline || `Download ${appName} Android Apps`}
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-slate-300 max-w-2xl">
              {config?.description ||
                "সরাসরি আপনার অ্যান্ড্রয়েড ফোনে Official User APK অথবা Agent Desk APK ডাউনলোড করে ইনস্টল করুন।"}
            </p>
          </div>
          {config?.enabled === false && (
            <div className="w-full rounded-xl border border-amber-400/40 bg-amber-400/10 px-3.5 py-2 text-xs text-amber-200">
              APK downloads are currently paused by the administrator. You can still use the Web App below.
            </div>
          )}
          {!isInstalled && isInstallable && (
            <button
              type="button"
              onClick={() => void install()}
              className="min-h-[36px] px-4 py-1.5 rounded-full border border-white/20 bg-white/10 hover:bg-white/15 text-xs font-bold text-amber-300 cursor-pointer whitespace-nowrap shrink-0"
            >
              Install Web App
            </button>
          )}
        </div>

        {/* Dual APK Download Cards (No Images, Compact & High Contrast) */}
        <div className={`grid grid-cols-1 ${showAgent ? "md:grid-cols-2" : ""} gap-4`}>
          {/* Official User APK */}
          <div className="rounded-2xl border border-amber-400/35 bg-[#0A1533] p-5 flex flex-col justify-between gap-4">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-extrabold text-white truncate">
                      {appName} Official APK
                    </h2>
                    <p className="text-[11px] text-amber-300 font-medium">
                      For Players &amp; Shop Users
                    </p>
                  </div>
                </div>
                <span className="font-mono text-xs font-bold text-amber-300 tabular-nums shrink-0">
                  {versionName}
                </span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                1-Tap ticket purchase, live draw countdown notifications, shop orders, and automatic bKash/Nagad wallet sync.
              </p>

              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
                <div>
                  <span className="text-slate-400 block">Size</span>
                  <span className="font-mono font-bold text-white tabular-nums">{sizeLabel}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Android</span>
                  <span className="font-mono font-bold text-white tabular-nums">{minAndroid}</span>
                </div>
                <div>
                  <span className="text-slate-400 block">Installs</span>
                  <span className="font-mono font-bold text-emerald-300 tabular-nums">
                    {downloads > 0 ? downloads.toLocaleString() : "Ready"}
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() =>
                  triggerApkDownload(
                    "official",
                    config,
                    () => showToast("Official APK is not uploaded yet in Admin Settings.", "info"),
                    showToast
                  )
                }
                className="w-full min-h-[42px] px-5 py-2.5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 text-[#071128] text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                <span>
                  {config?.hasDownloadReady
                    ? `Download Official APK (${sizeLabel})`
                    : "Official APK Pending Upload"}
                </span>
              </button>
              <p className="text-[10.5px] font-mono text-slate-400 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-emerald-300">
                  <ShieldCheck className="w-3 h-3" />
                  Verified Official
                </span>
                <span className="truncate">{packageName}</span>
              </p>
            </div>
          </div>

          {/* Agent Desk APK */}
          {showAgent && (
            <div className="rounded-2xl border border-emerald-400/35 bg-[#0A1533] p-5 flex flex-col justify-between gap-4">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-xl bg-emerald-400/15 border border-emerald-400/35 text-emerald-300 flex items-center justify-center shrink-0">
                      <UserCheck className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-base font-extrabold text-white truncate">
                        {agentName} APK
                      </h2>
                      <p className="text-[11px] text-emerald-300 font-medium">
                        For Verified Agents &amp; Sub-Agents
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-bold text-emerald-300 tabular-nums shrink-0">
                    {agentVersion}
                  </span>
                </div>

                <p className="text-xs text-slate-300 leading-relaxed">
                  Agent Cash Desk, instant user deposits &amp; withdrawals, commission tracking, and SMS verification tools.
                </p>

                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10 text-[11px]">
                  <div>
                    <span className="text-slate-400 block">Size</span>
                    <span className="font-mono font-bold text-white tabular-nums">{agentSize}</span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Android</span>
                    <span className="font-mono font-bold text-white tabular-nums">
                      {agentMinAndroid}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block">Installs</span>
                    <span className="font-mono font-bold text-emerald-300 tabular-nums">
                      {agentDownloads > 0 ? agentDownloads.toLocaleString() : "Ready"}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() =>
                    triggerApkDownload(
                      "agent",
                      config,
                      () => showToast("Agent APK is not uploaded yet in Admin Settings.", "info"),
                      showToast
                    )
                  }
                  className="w-full min-h-[42px] px-5 py-2.5 rounded-full border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap transition-colors"
                >
                  <Download className="w-4 h-4 text-emerald-300" />
                  <span>
                    {config?.agentHasDownloadReady
                      ? `Download Agent APK (${agentSize})`
                      : "Agent APK Pending Upload"}
                  </span>
                </button>
                <p className="text-[10.5px] font-mono text-slate-400 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <ShieldCheck className="w-3 h-3" />
                    Agent Build
                  </span>
                  <span className="truncate">{agentPackageName}</span>
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Compact 3-Step Install Guide */}
        <section className="rounded-2xl border border-white/10 bg-[#0A1533] p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-extrabold text-white">
            Install Guide (৩টি সহজ ধাপ)
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-slate-300">
            <div className="rounded-xl bg-[#071026] border border-white/10 p-3.5 space-y-1">
              <p className="font-bold text-amber-300">01. Download APK</p>
              <p className="leading-relaxed">
                উপরের <strong>Official APK</strong> বা <strong>Agent APK</strong> ডাউনলোড করুন।
              </p>
            </div>
            <div className="rounded-xl bg-[#071026] border border-white/10 p-3.5 space-y-1">
              <p className="font-bold text-amber-300">02. Allow Source</p>
              <p className="leading-relaxed">
                ফাইল ট্যাপ করে <strong>Settings → Allow from this source</strong> অন করুন।
              </p>
            </div>
            <div className="rounded-xl bg-[#071026] border border-white/10 p-3.5 space-y-1">
              <p className="font-bold text-emerald-300">03. Install &amp; Open</p>
              <p className="leading-relaxed">
                ইনস্টল শেষে লগইন করুন—সব ডাটা ওয়য়েবের সাথে সিঙ্ক থাকবে।
              </p>
            </div>
          </div>

          {config?.releaseNotes && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
              <span>
                <strong className="text-white">Release Notes:</strong> {config.releaseNotes}
              </span>
              <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Live Web Sync
              </span>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
