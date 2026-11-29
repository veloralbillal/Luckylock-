import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  CheckCircle2,
  Headphones,
  ImagePlus,
  Megaphone,
  MessageCircle,
  Radio,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Shield,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
} from "lucide-react";
import { apiRequest } from "../../lib/api";
import {
  DEFAULT_PUSH_NOTIFICATION_LOGO,
  dispatchNativeBarNotification,
  requestMobileNotificationPermission,
  setNativeNotificationConfig,
} from "../../lib/nativeNotifications";
import type { AdminOverviewResponse, SiteSettings } from "../../types/lottery";
import { useToast } from "../ToastProvider";

interface AdminNotificationsWorkspaceProps {
  data: AdminOverviewResponse;
  siteName?: string;
  settingsDraft: SiteSettings | null;
  setSettingsDraft: React.Dispatch<React.SetStateAction<SiteSettings | null>>;
  onSave: (e: React.FormEvent) => Promise<void>;
  onSaved?: () => Promise<void> | void;
  onRefreshPublic?: () => void;
  saving: boolean;
  currencySymbol: string;
}

export function AdminNotificationsWorkspace({
  siteName = "Lottery Winner",
  settingsDraft,
  setSettingsDraft,
  onSave,
  onSaved,
  onRefreshPublic,
  saving,
}: AdminNotificationsWorkspaceProps) {
  const { showToast } = useToast();
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [broadcastTitle, setBroadcastTitle] = useState("");
  const [broadcastMessage, setBroadcastMessage] = useState("");
  const [broadcastTargetUrl, setBroadcastTargetUrl] = useState("/");
  const [broadcastTargetRole, setBroadcastTargetRole] = useState<
    "all" | "user" | "admin" | "agent" | "representative"
  >("all");
  const [broadcastSending, setBroadcastSending] = useState(false);

  const savedPushLogo = settingsDraft?.notificationFlags?.pushLogoUrl || null;
  const [logoUrlInput, setLogoUrlInput] = useState<string>(savedPushLogo || "");
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [removeLogo, setRemoveLogo] = useState(false);
  const [logoSaving, setLogoSaving] = useState(false);
  const [testingPush, setTestingPush] = useState(false);

  useEffect(() => {
    setLogoUrlInput(savedPushLogo || "");
    setLogoDataUrl(null);
    setRemoveLogo(false);
  }, [savedPushLogo]);

  if (!settingsDraft) return null;

  const flags = {
    notificationsEnabled: settingsDraft.notificationFlags?.notificationsEnabled !== false,
    agentDepositNotifications: settingsDraft.notificationFlags?.agentDepositNotifications !== false,
    lotteryResultsNotifications: settingsDraft.notificationFlags?.lotteryResultsNotifications !== false,
    depositApprovedNotifications: settingsDraft.notificationFlags?.depositApprovedNotifications !== false,
    shopOrderNotifications: settingsDraft.notificationFlags?.shopOrderNotifications !== false,
    withdrawalApprovedNotifications:
      settingsDraft.notificationFlags?.withdrawalApprovedNotifications !== false,
    nativePushBarAlerts: settingsDraft.notificationFlags?.nativePushBarAlerts !== false,
    messagePushNotifications: settingsDraft.notificationFlags?.messagePushNotifications !== false,
    messagePushUser: settingsDraft.notificationFlags?.messagePushUser !== false,
    messagePushAdmin: settingsDraft.notificationFlags?.messagePushAdmin !== false,
    messagePushAgent: settingsDraft.notificationFlags?.messagePushAgent !== false,
    messagePushRepresentative:
      settingsDraft.notificationFlags?.messagePushRepresentative !== false,
    pushLogoUrl: settingsDraft.notificationFlags?.pushLogoUrl ?? null,
  };

  const effectiveLogoPreview = removeLogo
    ? DEFAULT_PUSH_NOTIFICATION_LOGO
    : logoDataUrl || logoUrlInput.trim() || savedPushLogo || DEFAULT_PUSH_NOTIFICATION_LOGO;

  const hasCustomLogo = Boolean(
    !removeLogo && (logoDataUrl || logoUrlInput.trim() || savedPushLogo)
  );

  const hasUnsavedLogoChanges =
    removeLogo
      ? Boolean(savedPushLogo)
      : Boolean(logoDataUrl) || logoUrlInput.trim() !== (savedPushLogo || "");

  const updateFlag = (
    key:
      | "notificationsEnabled"
      | "agentDepositNotifications"
      | "lotteryResultsNotifications"
      | "depositApprovedNotifications"
      | "shopOrderNotifications"
      | "withdrawalApprovedNotifications"
      | "nativePushBarAlerts"
      | "messagePushNotifications"
      | "messagePushUser"
      | "messagePushAdmin"
      | "messagePushAgent"
      | "messagePushRepresentative",
    val: boolean
  ) => {
    setSettingsDraft({
      ...settingsDraft,
      notificationFlags: {
        ...flags,
        [key]: val,
      },
    });
  };

  const handleLogoFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a PNG, JPG, WebP, GIF, or AVIF image.", "error");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      showToast("Push notification logo must be smaller than 4 MB.", "error");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      if (result.startsWith("data:image/")) {
        setLogoDataUrl(result);
        setRemoveLogo(false);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSavePushLogo = async () => {
    setLogoSaving(true);
    try {
      const payload: Record<string, unknown> = {};
      if (removeLogo || (!logoDataUrl && !logoUrlInput.trim())) {
        payload.removeLogo = true;
      } else if (logoDataUrl) {
        payload.logoDataUrl = logoDataUrl;
      } else {
        payload.pushLogoUrl = logoUrlInput.trim();
      }

      const res = await apiRequest<{
        success: boolean;
        message?: string;
        pushLogoUrl?: string | null;
        notificationFlags?: SiteSettings["notificationFlags"];
      }>("/api/admin/notifications/logo", {
        method: "PUT",
        body: payload,
      });

      const nextLogo = res.pushLogoUrl ?? null;
      setLogoDataUrl(null);
      setRemoveLogo(false);
      setLogoUrlInput(nextLogo || "");
      setSettingsDraft((prev) =>
        prev
          ? {
              ...prev,
              notificationFlags: res.notificationFlags || {
                ...flags,
                pushLogoUrl: nextLogo,
              },
            }
          : prev
      );
      setNativeNotificationConfig({ pushLogoUrl: nextLogo });
      showToast(res.message || "Push notification logo updated!", "success");
      if (onSaved) await onSaved();
      if (onRefreshPublic) onRefreshPublic();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to save push notification logo.",
        "error"
      );
    } finally {
      setLogoSaving(false);
    }
  };

  const handleResetDefaultLogo = async () => {
    setLogoDataUrl(null);
    setLogoUrlInput("");
    setRemoveLogo(true);
    if (!savedPushLogo) {
      showToast("Push notification logo is already using the default icon.", "info");
      return;
    }
    setLogoSaving(true);
    try {
      const res = await apiRequest<{
        success: boolean;
        message?: string;
        pushLogoUrl?: string | null;
        notificationFlags?: SiteSettings["notificationFlags"];
      }>("/api/admin/notifications/logo", {
        method: "PUT",
        body: { removeLogo: true },
      });
      setRemoveLogo(false);
      setSettingsDraft((prev) =>
        prev
          ? {
              ...prev,
              notificationFlags: res.notificationFlags || {
                ...flags,
                pushLogoUrl: null,
              },
            }
          : prev
      );
      setNativeNotificationConfig({ pushLogoUrl: null });
      showToast(res.message || "Push notification logo reset to default.", "success");
      if (onSaved) await onSaved();
      if (onRefreshPublic) onRefreshPublic();
    } catch (err: unknown) {
      showToast(
        err instanceof Error ? err.message : "Failed to reset push notification logo.",
        "error"
      );
    } finally {
      setLogoSaving(false);
    }
  };

  const handleTestPushNotification = async () => {
    setTestingPush(true);
    try {
      const perm = await requestMobileNotificationPermission();
      if (perm === "denied") {
        showToast("Browser notifications are blocked in site settings.", "error");
        return;
      }
      if (perm === "unsupported") {
        showToast("Native push notifications are not supported in this browser.", "info");
        return;
      }
      const dispatched = await dispatchNativeBarNotification({
        title: `${siteName} — Push Preview`,
        body: "This is how your mobile push notification bar alert & logo look to players!",
        tag: `push_logo_test_${Date.now()}`,
        icon: effectiveLogoPreview,
        badge: effectiveLogoPreview,
        url: "/",
        requireInteraction: false,
        force: true,
      });
      if (dispatched) {
        showToast("Test push notification sent to your notification bar!", "success");
      } else {
        showToast("Allow notification permission to preview the native bar alert.", "info");
      }
    } finally {
      setTestingPush(false);
    }
  };

  const handleSendBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) {
      showToast("Please provide both title and message for broadcast.", "error");
      return;
    }
    setBroadcastSending(true);
    try {
      const res = await apiRequest<{ success: boolean; message?: string }>(
        "/api/admin/notifications/broadcast",
        {
          method: "POST",
          body: {
            title: broadcastTitle.trim(),
            message: broadcastMessage.trim(),
            url: broadcastTargetUrl.trim(),
            targetRole: broadcastTargetRole,
          },
        }
      );
      showToast(res.message || "Broadcast notification sent successfully.", "success");
      setBroadcastTitle("");
      setBroadcastMessage("");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Failed to send broadcast.", "error");
    } finally {
      setBroadcastSending(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="rounded-2xl bg-gradient-to-r from-slate-950 via-[#0B1530] to-slate-900 border border-amber-400/20 p-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute -right-8 -top-8 w-44 h-44 bg-amber-500/10 rounded-full blur-2xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/30 text-amber-300 text-xs font-semibold mb-3">
              <Bell className="w-3.5 h-3.5" />
              Live Notification Engine & Control
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              System Notification Center
            </h2>
            <p className="mt-1 text-sm text-slate-300 max-w-2xl">
              Configure automated event triggers, customize the Push Notification Logo for mobile notification bar alerts, and broadcast live updates.
            </p>
          </div>
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm shadow-lg transition-all cursor-pointer whitespace-nowrap disabled:opacity-50"
          >
            {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
            Save Notification Settings
          </button>
        </div>
      </div>

      {/* Push Notification Logo Manager */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <ImagePlus className="w-4 h-4 text-amber-600" />
              Push Notification Logo
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Change the app icon / logo shown inside native mobile notification bar alerts and browser push notifications.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleTestPushNotification()}
              disabled={testingPush}
              className="min-h-[36px] px-3.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
            >
              <BellRing className="w-3.5 h-3.5 text-amber-600" />
              {testingPush ? "Sending..." : "Test Push Alert"}
            </button>
            {hasCustomLogo && (
              <button
                type="button"
                onClick={() => void handleResetDefaultLogo()}
                disabled={logoSaving}
                className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors disabled:opacity-50"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Default
              </button>
            )}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* Left: Upload & URL Controls */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-4 rounded-xl border border-slate-200 bg-slate-50/70">
              <div className="w-16 h-16 rounded-2xl bg-white border border-slate-200 shadow-xs flex items-center justify-center overflow-hidden shrink-0">
                <img
                  src={effectiveLogoPreview}
                  alt="Push Notification Logo Preview"
                  className="w-full h-full object-cover"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = DEFAULT_PUSH_NOTIFICATION_LOGO;
                  }}
                />
              </div>

              <div className="min-w-0 flex-1 space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    {hasCustomLogo ? "Custom Push Logo Active" : "Default App Icon (/pwa-192x192.png)"}
                  </span>
                  {hasUnsavedLogoChanges && (
                    <span className="text-[11px] font-semibold text-amber-700">
                      · Unsaved change
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500">
                  Recommended: square PNG or WebP (192×192px or 512×512px, max 4 MB).
                </p>

                <div className="flex flex-wrap items-center gap-2 pt-0.5">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
                    onChange={handleLogoFileChange}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => logoInputRef.current?.click()}
                    className="min-h-[36px] px-3.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    {hasCustomLogo ? "Change Logo" : "Upload Logo"}
                  </button>
                  {hasCustomLogo && (
                    <button
                      type="button"
                      onClick={() => {
                        setLogoDataUrl(null);
                        setLogoUrlInput("");
                        setRemoveLogo(true);
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-2.5">
              <div className="flex-1 min-w-0">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Or Enter Push Logo Image URL
                </label>
                <input
                  type="text"
                  maxLength={400}
                  value={logoDataUrl ? "(Uploaded image ready to save)" : logoUrlInput}
                  disabled={Boolean(logoDataUrl)}
                  onChange={(e) => {
                    setRemoveLogo(false);
                    setLogoUrlInput(e.target.value);
                  }}
                  placeholder="https://example.com/logo.png or leave blank for default"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-500 disabled:bg-slate-100 disabled:text-slate-500"
                />
              </div>
              <button
                type="button"
                onClick={() => void handleSavePushLogo()}
                disabled={logoSaving}
                className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap transition-colors disabled:opacity-50"
              >
                {logoSaving ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Save className="w-3.5 h-3.5" />
                )}
                {logoSaving ? "Saving..." : "Save Push Logo"}
              </button>
            </div>
          </div>

          {/* Right: Live Mobile Notification Bar Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-gradient-to-br from-slate-900 via-[#0B1530] to-slate-950 p-4 border border-slate-800 shadow-inner">
              <div className="flex items-center justify-between text-[11px] text-slate-400 mb-3 px-1">
                <span className="font-semibold uppercase tracking-wider">Mobile Push Bar Preview</span>
                <span className="font-mono">now</span>
              </div>
              <div className="rounded-2xl bg-white/95 backdrop-blur-md p-3.5 shadow-lg border border-white flex items-start gap-3">
                <div className="w-11 h-11 rounded-xl bg-slate-100 border border-slate-200 overflow-hidden shrink-0 flex items-center justify-center">
                  <img
                    src={effectiveLogoPreview}
                    alt="Notification Bar Icon"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).src = DEFAULT_PUSH_NOTIFICATION_LOGO;
                    }}
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-slate-500 truncate">
                      {siteName} · System Alert
                    </p>
                    <span className="text-[10px] text-slate-400 shrink-0">Just now</span>
                  </div>
                  <p className="text-xs font-bold text-slate-900 mt-0.5 truncate">
                    Deposit Approved &amp; Money Added
                  </p>
                  <p className="text-[11px] text-slate-600 line-clamp-2 mt-0.5 leading-snug">
                    Your deposit has been verified and credited to your wallet balance!
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Granular Notification Toggles */}
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h3 className="text-base font-bold text-slate-900">Master &amp; Event Toggles</h3>
                <p className="text-xs text-slate-500">Enable or disable specific event triggers across the platform.</p>
              </div>
              <div className="inline-flex items-center gap-2">
                <span className="text-xs font-semibold text-slate-700">Global Master Switch</span>
                <input
                  type="checkbox"
                  checked={flags.notificationsEnabled}
                  onChange={(e) => updateFlag("notificationsEnabled", e.target.checked)}
                  className="w-5 h-5 accent-amber-500 rounded cursor-pointer"
                />
              </div>
            </div>

            <div className="space-y-4">
              {/* Toggle 1: Agent Deposit Orders */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Radio className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Agent Deposit &amp; Cash-In Orders</p>
                    <p className="text-xs text-slate-500">Notify assigned agents when players submit cash-in / deposit orders.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.agentDepositNotifications}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("agentDepositNotifications", e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                />
              </div>

              {/* Toggle 2: Lottery Results */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Lottery Purchase &amp; Draw Results</p>
                    <p className="text-xs text-slate-500">Notify users on ticket purchases and broadcast win/loss draw announcements.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.lotteryResultsNotifications}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("lotteryResultsNotifications", e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                />
              </div>

              {/* Toggle 3: Deposit Approved */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Deposit Approved &amp; Money Added</p>
                    <p className="text-xs text-slate-500">Notify user instantly when deposit is approved and credited to balance.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.depositApprovedNotifications}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("depositApprovedNotifications", e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                />
              </div>

              {/* Toggle 4: Shop Orders */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Megaphone className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Shop Purchase &amp; Order Approved</p>
                    <p className="text-xs text-slate-500">Notify user when store digital/physical order or VIP bundle is approved.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.shopOrderNotifications}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("shopOrderNotifications", e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                />
              </div>

              {/* Toggle 5: Withdrawal Approved */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Bell className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Withdrawal Request Approved</p>
                    <p className="text-xs text-slate-500">Notify user when admin approves payout and disburses funds.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.withdrawalApprovedNotifications}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("withdrawalApprovedNotifications", e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                />
              </div>

              {/* Toggle 6: Native Mobile Push Bar Alerts */}
              <div className="flex items-center justify-between p-4 rounded-xl border border-slate-100 bg-slate-50/70 hover:bg-slate-50 transition-colors">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Smartphone className="w-4 h-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">Native Mobile Notification Bar Alerts</p>
                    <p className="text-xs text-slate-500">Dispatch Web Push / ServiceWorker notifications to mobile notification bar.</p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.nativePushBarAlerts}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("nativePushBarAlerts", e.target.checked)}
                  className="w-4 h-4 accent-amber-500 rounded cursor-pointer disabled:opacity-40"
                />
              </div>
            </div>
          </div>

          {/* Incoming Message Push Notifications (Role-Separated) */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div className="flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-indigo-500/10 text-indigo-600 flex items-center justify-center shrink-0 mt-0.5">
                  <MessageCircle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Incoming Message Push Notifications
                  </h3>
                  <p className="text-xs text-slate-500">
                    Send live push notifications when anyone sends a message, with separate per-role delivery controls.
                  </p>
                </div>
              </div>
              <label className="inline-flex items-center gap-2 shrink-0 cursor-pointer">
                <span className="text-xs font-semibold text-slate-700">Message Push Master</span>
                <input
                  type="checkbox"
                  checked={flags.messagePushNotifications}
                  disabled={!flags.notificationsEnabled}
                  onChange={(e) => updateFlag("messagePushNotifications", e.target.checked)}
                  className="w-5 h-5 accent-indigo-600 rounded cursor-pointer disabled:opacity-40"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Role 1: User */}
              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition-colors cursor-pointer ${
                  flags.notificationsEnabled && flags.messagePushNotifications && flags.messagePushUser
                    ? "border-blue-200 bg-blue-50/40"
                    : "border-slate-100 bg-slate-50/70"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Users className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">User / Player</p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      Direct chats, Admin/Agent inbox replies, Community &amp; Live Support replies.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.messagePushUser}
                  disabled={!flags.notificationsEnabled || !flags.messagePushNotifications}
                  onChange={(e) => updateFlag("messagePushUser", e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0 mt-1 disabled:opacity-40"
                />
              </label>

              {/* Role 2: Admin */}
              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition-colors cursor-pointer ${
                  flags.notificationsEnabled && flags.messagePushNotifications && flags.messagePushAdmin
                    ? "border-amber-200 bg-amber-50/40"
                    : "border-slate-100 bg-slate-50/70"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-amber-500/10 text-amber-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Shield className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Admin / Staff</p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      Incoming Inbox, Shop Order chat, Direct &amp; Support escalation messages.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.messagePushAdmin}
                  disabled={!flags.notificationsEnabled || !flags.messagePushNotifications}
                  onChange={(e) => updateFlag("messagePushAdmin", e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0 mt-1 disabled:opacity-40"
                />
              </label>

              {/* Role 3: Agent */}
              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition-colors cursor-pointer ${
                  flags.notificationsEnabled && flags.messagePushNotifications && flags.messagePushAgent
                    ? "border-emerald-200 bg-emerald-50/40"
                    : "border-slate-100 bg-slate-50/70"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0 mt-0.5">
                    <UserCheck className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Agent / Sub-Agent</p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      Player direct messages, Shop order chats &amp; Agent Lounge messages.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.messagePushAgent}
                  disabled={!flags.notificationsEnabled || !flags.messagePushNotifications}
                  onChange={(e) => updateFlag("messagePushAgent", e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0 mt-1 disabled:opacity-40"
                />
              </label>

              {/* Role 4: Support Representative */}
              <label
                className={`flex items-start justify-between gap-3 p-4 rounded-xl border transition-colors cursor-pointer ${
                  flags.notificationsEnabled &&
                  flags.messagePushNotifications &&
                  flags.messagePushRepresentative
                    ? "border-purple-200 bg-purple-50/40"
                    : "border-slate-100 bg-slate-50/70"
                }`}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0 mt-0.5">
                    <Headphones className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900">Support Representative</p>
                    <p className="text-[11px] text-slate-500 leading-snug mt-0.5">
                      Assigned live support chats &amp; real-time customer messages in Rep Desk.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={flags.messagePushRepresentative}
                  disabled={!flags.notificationsEnabled || !flags.messagePushNotifications}
                  onChange={(e) => updateFlag("messagePushRepresentative", e.target.checked)}
                  className="w-4 h-4 accent-indigo-600 rounded cursor-pointer shrink-0 mt-1 disabled:opacity-40"
                />
              </label>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100">
              <p className="text-[11px] text-slate-500">
                Toggle any role above and click Save to apply role-separated message push rules immediately.
              </p>
              <button
                type="button"
                onClick={onSave}
                disabled={saving}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs transition-colors cursor-pointer shrink-0 disabled:opacity-50"
              >
                {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5 text-amber-400" />}
                Save Role Controls
              </button>
            </div>
          </div>
        </div>

        {/* Right: Broadcast Tool & Notification History */}
        <div className="lg:col-span-5 space-y-6">
          {/* Broadcast Form */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-1 flex items-center gap-2">
              <Send className="w-4 h-4 text-amber-500" />
              Broadcast System Notification
            </h3>
            <p className="text-xs text-slate-500 mb-4">
              Send an instant push alert to everyone or target a specific role separately.
            </p>

            <form onSubmit={handleSendBroadcast} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Target Audience / Role
                </label>
                <select
                  value={broadcastTargetRole}
                  onChange={(e) =>
                    setBroadcastTargetRole(
                      e.target.value as "all" | "user" | "admin" | "agent" | "representative"
                    )
                  }
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-900 focus:outline-none focus:border-amber-500"
                >
                  <option value="all">All Roles (User, Admin, Agent &amp; Representative)</option>
                  <option value="user">Users / Players Only</option>
                  <option value="admin">Admins &amp; Staff Only</option>
                  <option value="agent">Agents &amp; Sub-Agents Only</option>
                  <option value="representative">Support Representatives Only</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Notification Title</label>
                <input
                  type="text"
                  value={broadcastTitle}
                  onChange={(e) => setBroadcastTitle(e.target.value)}
                  placeholder="e.g. Mega Jackpots Live Now!"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Message Body</label>
                <textarea
                  value={broadcastMessage}
                  onChange={(e) => setBroadcastMessage(e.target.value)}
                  rows={3}
                  placeholder="Enter broadcast announcement details..."
                  className="w-full rounded-xl border border-slate-200 p-3 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Target Action URL or Hash</label>
                <input
                  type="text"
                  value={broadcastTargetUrl}
                  onChange={(e) => setBroadcastTargetUrl(e.target.value)}
                  placeholder="/shop or #campaigns"
                  className="w-full min-h-[40px] rounded-xl border border-slate-200 px-3.5 py-2 text-xs text-slate-900 focus:outline-none focus:border-amber-500"
                />
              </div>

              <button
                type="submit"
                disabled={broadcastSending}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs shadow-md transition-colors cursor-pointer disabled:opacity-50"
              >
                {broadcastSending ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4 text-amber-400" />}
                {broadcastTargetRole === "all"
                  ? "Broadcast to All Roles"
                  : broadcastTargetRole === "user"
                  ? "Broadcast to Users Only"
                  : broadcastTargetRole === "admin"
                  ? "Broadcast to Admins Only"
                  : broadcastTargetRole === "agent"
                  ? "Broadcast to Agents Only"
                  : "Broadcast to Representatives Only"}
              </button>
            </form>
          </div>

          {/* Recent Notification Queue Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h3 className="text-base font-bold text-slate-900 mb-1">System Audit &amp; Status</h3>
            <p className="text-xs text-slate-500 mb-4">Real-time status of notification workers and delivery channels.</p>
            <div className="space-y-3">
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="text-slate-600 font-medium">Active Notification Channels</span>
                <span className="font-mono font-semibold text-slate-900">In-App Inbox + Native Bar</span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="text-slate-600 font-medium">Service Worker Push Status</span>
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-600">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                  Active (/sw.js)
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="text-slate-600 font-medium">Push Logo Asset</span>
                <span className="font-mono font-semibold text-slate-800 truncate max-w-[180px]">
                  {savedPushLogo ? "Custom Uploaded Logo" : "/pwa-192x192.png"}
                </span>
              </div>
              <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 border border-slate-100 text-xs">
                <span className="text-slate-600 font-medium">Agent Broadcast Route</span>
                <span className="font-mono font-semibold text-blue-600">Enabled</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
