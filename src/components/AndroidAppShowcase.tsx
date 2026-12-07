import {
  ArrowRight,
  Download,
  HelpCircle,
  ShieldCheck,
  Smartphone,
  UserCheck,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { usePWAInstall } from "../lib/nativeNotifications";
import type { AndroidAppConfig } from "../types/lottery";
import { useToast } from "./ToastProvider";

export function triggerApkDownload(
  kind: "official" | "agent",
  config: AndroidAppConfig | undefined,
  onFallbackGuide: () => void,
  showToast: (msg: string, type?: "success" | "error" | "info") => void
) {
  const ready =
    kind === "agent" ? config?.agentHasDownloadReady : config?.hasDownloadReady;
  const url =
    kind === "agent" ? config?.agentResolvedDownloadUrl : config?.resolvedDownloadUrl;

  if (ready && url) {
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "");
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast(
      `${kind === "agent" ? "Agent" : "Official"} APK download started! Open the file to install.`,
      "success"
    );
    return;
  }
  onFallbackGuide();
}

export function AndroidInstallGuideModal({
  open,
  onClose,
  config,
  siteName,
}: {
  open: boolean;
  onClose: () => void;
  config?: AndroidAppConfig;
  siteName: string;
}) {
  const { showToast } = useToast();
  const { isInstallable, isInstalled, install } = usePWAInstall();

  const appName = config?.appName || siteName || "Lottery Winner";
  const versionName = config?.versionName || "v1.0.0";
  const sizeLabel = config?.fileSizeLabel || "14.8 MB";
  const agentName = config?.agentAppName || `${siteName || "Lottery Winner"} Agent`;
  const agentVersion = config?.agentVersionName || "v1.0.0";
  const agentSize = config?.agentFileSizeLabel || "12.4 MB";
  const showAgent = config?.agentEnabled !== false;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="w-full max-w-md rounded-2xl border border-blue-400/35 bg-[#091330] text-white p-5 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[11px] text-amber-300 font-medium tabular-nums">
                  Android APK · Official ({versionName}) {showAgent ? `& Agent (${agentVersion})` : ""}
                </p>
                <h3 className="mt-0.5 text-base font-extrabold text-white">
                  How to Install {appName} APK
                </h3>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Close APK install guide"
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!config?.hasDownloadReady && (!showAgent || !config?.agentHasDownloadReady) && (
              <div className="rounded-xl border border-amber-400/35 bg-amber-400/10 px-3 py-2 text-xs text-amber-100 leading-relaxed">
                Admin → Website Settings থেকে `.apk` ফাইল আপলোড করলে এখানে সরাসরি ডাউনলোড বাটন সক্রিয় হবে।
              </div>
            )}

            <ol className="space-y-2.5 text-xs text-slate-200">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-amber-400 text-[#071128] font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <div>
                  <span className="font-bold text-white">Download APK:</span> আপনার প্রয়োজন অনুযায়ী{" "}
                  <strong>Official APK</strong> (Player) অথবা <strong>Agent APK</strong> ডাউনলোড করুন।
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-white/15 border border-white/20 text-amber-300 font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <div>
                  <span className="font-bold text-white">Allow Source:</span> ফাইল ওপেন করে অনুমতি চাইলে{" "}
                  <strong>Settings → Allow from this source</strong> অন করুন।
                </div>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-white/15 border border-white/20 text-emerald-300 font-mono font-extrabold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <div>
                  <span className="font-bold text-white">Install &amp; Sign In:</span> ইনস্টল শেষে
                  আপনার একাউন্ট দিয়ে লগইন করুন—ব্যালেন্স ও ডাটা অটো সিঙ্ক থাকবে।
                </div>
              </li>
            </ol>

            <div className="pt-1 flex flex-wrap items-center gap-2">
              {config?.hasDownloadReady && (
                <button
                  type="button"
                  onClick={() => triggerApkDownload("official", config, () => undefined, showToast)}
                  className="flex-1 min-h-[40px] rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 px-4 py-2 text-xs font-extrabold text-[#071128] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Official APK ({sizeLabel})</span>
                </button>
              )}

              {showAgent && config?.agentHasDownloadReady && (
                <button
                  type="button"
                  onClick={() => triggerApkDownload("agent", config, () => undefined, showToast)}
                  className="flex-1 min-h-[40px] rounded-full border border-emerald-400/45 bg-emerald-500/20 hover:bg-emerald-500/30 px-4 py-2 text-xs font-extrabold text-emerald-200 inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{agentName.includes("Agent") ? "Agent APK" : agentName} ({agentSize})</span>
                </button>
              )}

              {!config?.hasDownloadReady && !isInstalled && isInstallable && (
                <button
                  type="button"
                  onClick={() => void install()}
                  className="flex-1 min-h-[40px] rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 px-4 py-2 text-xs font-extrabold text-[#071128] inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Install Web App</span>
                </button>
              )}

              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-4 py-2 rounded-full border border-white/15 bg-white/10 hover:bg-white/15 text-xs font-semibold text-white cursor-pointer whitespace-nowrap"
              >
                Close
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function AndroidAppTopBanner({
  config,
  siteName,
  onOpenAppPage,
}: {
  config?: AndroidAppConfig;
  siteName: string;
  onOpenAppPage: () => void;
}) {
  const { showToast } = useToast();
  const [guideOpen, setGuideOpen] = useState(false);

  if (config && config.enabled === false) {
    return null;
  }

  const appName = config?.appName || siteName || "Lottery Winner";
  const versionName = config?.versionName || "v1.0.0";
  const sizeLabel = config?.fileSizeLabel || "14.8 MB";
  const showAgent = config?.agentEnabled !== false;
  const agentSize = config?.agentFileSizeLabel || "12.4 MB";

  return (
    <>
      <div className="rounded-xl border border-amber-400/30 bg-[#0B1738] px-3.5 sm:px-4 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
            <Smartphone className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs sm:text-sm font-bold text-white truncate">
              {appName} Android APK
              <span className="ml-2 font-mono text-[11px] font-medium text-amber-300/90 tabular-nums">
                {versionName} · {sizeLabel}
              </span>
            </p>
            <p className="text-[11px] text-slate-300/85 truncate">
              {showAgent
                ? "Official Player APK & Agent Desk APK সরাসরি ডাউনলোড করুন"
                : "দ্রুত টিকেট, লাইভ ড্র অ্যালার্ট ও ইনস্ট্যান্ট পেমেন্ট"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => triggerApkDownload("official", config, onOpenAppPage, showToast)}
            className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 text-[#071128] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Official APK</span>
          </button>

          {showAgent && (
            <button
              type="button"
              onClick={() => triggerApkDownload("agent", config, onOpenAppPage, showToast)}
              title={`Download Agent APK (${agentSize})`}
              className="min-h-[34px] px-3.5 py-1.5 rounded-full border border-emerald-400/45 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <UserCheck className="w-3.5 h-3.5 text-emerald-300" />
              <span>Agent APK</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            aria-label="APK Install Guide"
            className="min-h-[34px] px-2.5 py-1.5 rounded-full border border-white/15 bg-white/10 hover:bg-white/15 text-slate-200 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
          >
            <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden md:inline">Guide</span>
          </button>
        </div>
      </div>

      <AndroidInstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        config={config}
        siteName={siteName}
      />
    </>
  );
}

export function AndroidAppShowcaseSection({
  config,
  siteName,
  onOpenAppPage,
}: {
  config?: AndroidAppConfig;
  siteName: string;
  jackpotAmount?: number;
  currencySymbol?: string;
  onOpenAppPage: () => void;
}) {
  const { showToast } = useToast();
  const [guideOpen, setGuideOpen] = useState(false);

  if (config && config.enabled === false) {
    return null;
  }

  const appName = config?.appName || siteName || "Lottery Winner";
  const versionName = config?.versionName || "v1.0.0";
  const sizeLabel = config?.fileSizeLabel || "14.8 MB";
  const minAndroid = config?.minAndroidVersion || "Android 7.0+";

  const showAgent = config?.agentEnabled !== false;
  const agentName = config?.agentAppName || `${siteName || "Lottery Winner"} Agent`;
  const agentVersion = config?.agentVersionName || "v1.0.0";
  const agentSize = config?.agentFileSizeLabel || "12.4 MB";
  const agentMinAndroid = config?.agentMinAndroidVersion || "Android 7.0+";

  return (
    <section
      id="android-app"
      aria-label="Official and Agent Android APK Download"
      className="max-w-7xl mx-auto w-full px-3.5 sm:px-6 lg:px-8 pb-8 sm:pb-10"
    >
      <div className="rounded-2xl border border-blue-400/30 bg-[#0A1533] p-4 sm:p-5 space-y-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.35)]">
        {/* Compact Section Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-amber-400/15 border border-amber-400/35 text-amber-300 flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-white truncate">
                Download Android Apps (APK)
              </h2>
              <p className="text-[11px] text-slate-300/80 truncate">
                {showAgent
                  ? "Official Player APK & Agent Desk APK — সরাসরি ফোনে ইনস্টল করুন"
                  : "সরাসরি ফোনে অফিসিয়াল APK ইনস্টল করুন"}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            <button
              type="button"
              onClick={() => setGuideOpen(true)}
              className="font-semibold text-slate-300 hover:text-white inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <HelpCircle className="w-3.5 h-3.5 text-amber-300" />
              <span>Install Guide</span>
            </button>
            <button
              type="button"
              onClick={onOpenAppPage}
              className="font-bold text-amber-300 hover:text-amber-200 inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <span>All Details</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Compact Two-Option Grid (Official APK & Agent APK — zero images) */}
        <div
          className={`grid grid-cols-1 ${showAgent ? "md:grid-cols-2" : ""} gap-3`}
        >
          {/* Option 1: Official User APK */}
          <div className="rounded-xl border border-amber-400/30 bg-[#071026] px-4 py-3 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                  {appName} Official APK
                </span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300/85 truncate">
                Player App · 1-Tap Tickets, Draw Alerts &amp; Wallet
              </p>
              <p className="mt-1 font-mono text-[10.5px] text-amber-300/90 tabular-nums">
                {versionName} · {sizeLabel} · {minAndroid}
                {config?.downloadCount ? ` · ${config.downloadCount.toLocaleString()} installs` : ""}
              </p>
            </div>

            <button
              type="button"
              onClick={() => triggerApkDownload("official", config, onOpenAppPage, showToast)}
              className="min-h-[38px] px-4 py-2 rounded-full bg-gradient-to-r from-[#FDE047] via-[#FACC15] to-[#EAB308] hover:brightness-105 text-[#071128] text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download</span>
            </button>
          </div>

          {/* Option 2: Agent Desk APK */}
          {showAgent && (
            <div className="rounded-xl border border-emerald-400/30 bg-[#071026] px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs sm:text-sm font-extrabold text-white truncate">
                    {agentName} APK
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] text-slate-300/85 truncate">
                  Agent App · Cash Desk, SMS Sync &amp; Fast Payouts
                </p>
                <p className="mt-1 font-mono text-[10.5px] text-emerald-300/90 tabular-nums">
                  {agentVersion} · {agentSize} · {agentMinAndroid}
                  {config?.agentDownloadCount
                    ? ` · ${config.agentDownloadCount.toLocaleString()} installs`
                    : ""}
                </p>
              </div>

              <button
                type="button"
                onClick={() => triggerApkDownload("agent", config, onOpenAppPage, showToast)}
                className="min-h-[38px] px-4 py-2 rounded-full border border-emerald-400/50 bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-100 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />
                <span>Agent APK</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <AndroidInstallGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        config={config}
        siteName={siteName}
      />
    </section>
  );
}
