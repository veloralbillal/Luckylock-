import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  Fingerprint,
  Globe,
  History,
  Image as ImageIcon,
  Mail,
  MessageSquare,
  Phone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Timer,
  User as UserIcon,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { formatTaka } from "../../components/LotteryVisuals";
import { useToast } from "../../components/ToastProvider";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import type {
  AdminMicroTaskSubmissionDetailsResponse,
  MicroTaskCategory,
  PublicUser,
} from "../../types/lottery";

interface AdminMicroTaskProofDetailsPageProps {
  currentAdmin: PublicUser;
  submissionId: string;
  currencySymbol: string;
  onBack: () => void;
  onSelectSubmission: (submissionId: string) => void;
  onOpenUserDetails?: (userId: string) => void;
  onOpenInboxChat?: (userId: string) => void;
  onRefreshParent?: () => void;
}

const CATEGORY_LABELS: Record<MicroTaskCategory, string> = {
  website_traffic: "Website Traffic / Visit",
  youtube: "YouTube Watch / Subscribe",
  social_media: "Social Media Follow / Like",
  app_signup: "App Install / Signup",
  review_survey: "Review / Survey",
  other: "Other Micro-Work",
};

function formatDateTime(value?: string | null): string {
  if (!value) return "—";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDuration(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return "Not recorded";
  if (seconds < 60) return `${seconds}s`;
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `${mins}m ${rem}s`;
}

export function AdminMicroTaskProofDetailsPage({
  currentAdmin,
  submissionId,
  currencySymbol,
  onBack,
  onSelectSubmission,
  onOpenUserDetails,
  onOpenInboxChat,
  onRefreshParent,
}: AdminMicroTaskProofDetailsPageProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [data, setData] = useState<AdminMicroTaskSubmissionDetailsResponse | null>(null);
  const [adminNote, setAdminNote] = useState("");
  const [busyAction, setBusyAction] = useState<"approve" | "reject" | "ban" | "unban" | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  // Ban confirmation modal state
  const [banModalOpen, setBanModalOpen] = useState(false);
  const [banReason, setBanReason] = useState("Submitted fake or invalid Daily Task proof.");
  const [alsoBlockIp, setAlsoBlockIp] = useState(false);

  const sym = data?.currencySymbol || currencySymbol || "৳";

  const loadDetails = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setErrorMsg(null);
      try {
        const res = await apiRequest<AdminMicroTaskSubmissionDetailsResponse>(
          `/api/admin/micro-tasks/submissions/${encodeURIComponent(submissionId)}/details`
        );
        setData(res);
        setAdminNote((prev) => (prev ? prev : res.submission.adminNote || ""));
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : "Could not load proof submission details.";
        setErrorMsg(msg);
        if (!silent) showToast(msg, "error");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [submissionId, showToast]
  );

  useEffect(() => {
    setAdminNote("");
    void loadDetails(false);
  }, [loadDetails]);

  useRealtimeEvents(["micro_tasks:updated"], () => {
    void loadDetails(true);
  });

  const handleReview = async (decision: "approve" | "reject") => {
    if (!data || busyAction) return;
    setBusyAction(decision);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/micro-tasks/submissions/${encodeURIComponent(data.submission.id)}/review`,
        {
          method: "POST",
          body: {
            decision,
            adminNote: adminNote.trim(),
          },
        }
      );
      showToast(res.message, decision === "approve" ? "success" : "info");
      await loadDetails(true);
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not process review.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleBanWorker = async () => {
    if (!data || busyAction) return;
    setBusyAction("ban");
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/micro-tasks/submissions/${encodeURIComponent(data.submission.id)}/ban-worker`,
        {
          method: "POST",
          body: {
            action: "ban",
            reason: banReason.trim() || "Banned during Daily Task Proof Review.",
            alsoBlockIp,
          },
        }
      );
      showToast(res.message, "success");
      setBanModalOpen(false);
      await loadDetails(true);
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not ban worker.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const handleUnbanWorker = async () => {
    if (!data || busyAction) return;
    setBusyAction("unban");
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/admin/micro-tasks/submissions/${encodeURIComponent(data.submission.id)}/ban-worker`,
        {
          method: "POST",
          body: {
            action: "unban",
            reason: adminNote.trim() || "Unbanned from Daily Task Proof Review.",
          },
        }
      );
      showToast(res.message, "success");
      await loadDetails(true);
      onRefreshParent?.();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not unban worker.", "error");
    } finally {
      setBusyAction(null);
    }
  };

  const sub = data?.submission;
  const task = data?.task;
  const worker = data?.worker;
  const summary = data?.workerSummary;
  const isWorkerBanned = worker?.status === "blocked";
  const isAdminOrSelf = Boolean(
    worker && (worker.role === "admin" || worker.id === currentAdmin.id)
  );
  const minStay = task?.minStaySeconds ?? sub?.taskMinStaySeconds ?? 0;
  const stayedEnough =
    sub?.timeSpentSeconds !== null &&
    sub?.timeSpentSeconds !== undefined &&
    sub.timeSpentSeconds >= minStay;

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-slate-900 pb-16">
      {/* Sticky Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="min-h-[44px] px-3 sm:px-3.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-800 text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Back to Proof Queue</span>
              <span className="sm:hidden">Back</span>
            </button>

            <div className="min-w-0">
              <p className="text-[11px] text-slate-500 truncate hidden sm:block">
                Admin / Daily Tasks / Proof Review / {sub ? `#${sub.id}` : submissionId}
              </p>
              <h1 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                {sub ? `@${sub.username} — ${sub.taskTitle}` : "Proof Submission Review"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {worker && onOpenInboxChat && (
              <button
                type="button"
                onClick={() => onOpenInboxChat(worker.id)}
                className="min-h-[44px] min-w-[44px] sm:min-w-0 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Message worker"
              >
                <MessageSquare className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">Inbox</span>
              </button>
            )}
            {worker && onOpenUserDetails && (
              <button
                type="button"
                onClick={() => onOpenUserDetails(worker.id)}
                className="min-h-[44px] min-w-[44px] sm:min-w-0 px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
                title="Open full user profile"
              >
                <UserIcon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                <span className="hidden sm:inline">User Profile</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void loadDetails(false)}
              className="min-h-[44px] min-w-[44px] px-3 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              aria-label="Refresh"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-3 sm:px-6 pt-5 space-y-5">
        {loading && !data ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center text-sm text-slate-500">
            Loading full proof submission details...
          </div>
        ) : errorMsg || !data || !sub ? (
          <div className="rounded-2xl border border-rose-200 bg-rose-50 p-8 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-600 mx-auto" />
            <p className="text-sm font-semibold text-rose-900">
              {errorMsg || "Submission not found."}
            </p>
            <button
              type="button"
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Return to Proof Queue
            </button>
          </div>
        ) : (
          <>
            {/* Status & Quick Decision Banner */}
            <div className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`px-2.5 py-1 rounded-lg font-bold uppercase tracking-wide ${
                        sub.status === "approved"
                          ? "bg-emerald-100 text-emerald-800"
                          : sub.status === "rejected"
                          ? "bg-rose-100 text-rose-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      Proof: {sub.status}
                    </span>
                    <span
                      className={`px-2.5 py-1 rounded-lg font-bold uppercase tracking-wide ${
                        isWorkerBanned
                          ? "bg-rose-600 text-white"
                          : "bg-sky-100 text-sky-800"
                      }`}
                    >
                      Account: {isWorkerBanned ? "Banned" : "Active"}
                    </span>
                    <span className="font-mono font-bold text-emerald-700 text-sm">
                      Reward: {formatTaka(sub.rewardAmount, sym)}
                    </span>
                  </div>
                  <h2 className="text-lg sm:text-xl font-bold text-slate-900">{sub.taskTitle}</h2>
                  <p className="text-xs text-slate-500 font-mono">
                    Submission ID: {sub.id} · Submitted {formatDateTime(sub.createdAt)}
                  </p>
                </div>

                {worker && (
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {!isWorkerBanned ? (
                      <button
                        type="button"
                        disabled={Boolean(busyAction) || isAdminOrSelf}
                        onClick={() => setBanModalOpen(true)}
                        className="min-h-[42px] px-4 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                        title={
                          isAdminOrSelf
                            ? "Cannot ban admin or your own account"
                            : "Ban worker account"
                        }
                      >
                        <Ban className="w-4 h-4" />
                        Ban Worker
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={Boolean(busyAction)}
                        onClick={() => void handleUnbanWorker()}
                        className="min-h-[42px] px-4 rounded-xl border border-emerald-300 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        {busyAction === "unban" ? "Unbanning..." : "Unban Worker"}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {isWorkerBanned && worker?.suspendedReason && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-900 flex items-start gap-2.5">
                  <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Account is currently banned</p>
                    <p className="mt-0.5 text-rose-800">
                      Reason: {worker.suspendedReason}
                      {worker.suspendedAt ? ` · Banned at ${formatDateTime(worker.suspendedAt)}` : ""}
                    </p>
                  </div>
                </div>
              )}

              {/* Admin Note + Approve / Decline Controls */}
              <div className="border-t border-slate-100 pt-4 space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Admin Review Note / Decline Reason
                  </label>
                  <textarea
                    rows={2}
                    value={adminNote}
                    onChange={(e) => setAdminNote(e.target.value)}
                    disabled={sub.status !== "pending"}
                    placeholder={
                      sub.status === "pending"
                        ? "Optional note for approval, or clear reason if declining..."
                        : "Already reviewed."
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-slate-900/15 disabled:opacity-75"
                  />
                </div>

                {sub.status === "pending" ? (
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleReview("approve")}
                      className="min-h-[44px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      {busyAction === "approve"
                        ? "Approving..."
                        : `Approve & Pay ${formatTaka(sub.rewardAmount, sym)}`}
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(busyAction)}
                      onClick={() => void handleReview("reject")}
                      className="min-h-[44px] px-5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <XCircle className="w-4 h-4" />
                      {busyAction === "reject" ? "Declining..." : "Decline / Reject Proof"}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 bg-slate-50 border border-slate-200/80 rounded-xl px-4 py-2.5">
                    <ClipboardCheck className="w-4 h-4 text-slate-500 shrink-0" />
                    <span>
                      Already <strong className="uppercase">{sub.status}</strong> by{" "}
                      <strong>@{sub.reviewedByUsername || "admin"}</strong>
                      {sub.reviewedAt ? ` on ${formatDateTime(sub.reviewedAt)}` : ""}
                      {sub.adminNote ? ` — Note: "${sub.adminNote}"` : ""}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Duplicate IP / Multi-Account Warning */}
            {data.duplicateIpAccounts.length > 0 && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50 p-5 space-y-3">
                <div className="flex items-center gap-2 text-amber-900">
                  <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
                  <h3 className="text-sm font-bold">
                    Multi-Account / Shared IP Alert ({data.duplicateIpAccounts.length})
                  </h3>
                </div>
                <p className="text-xs text-amber-800">
                  Other accounts match this submission&apos;s IP address or device fingerprint. Check carefully before paying out.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {data.duplicateIpAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onOpenUserDetails?.(acc.id)}
                      className="text-left rounded-xl border border-amber-200 bg-white px-3.5 py-2.5 hover:border-amber-400 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 truncate">
                          @{acc.username}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded uppercase ${
                            acc.status === "blocked"
                              ? "bg-rose-100 text-rose-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {acc.status === "blocked" ? "Banned" : "Active"}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 truncate mt-0.5">{acc.email}</p>
                      <p className="text-[10px] text-amber-700 mt-1 font-medium">
                        {acc.matchedOn.join(" · ")}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Main 2-Column Content */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Left 2 cols: Proof Screenshot + Note + Metadata */}
              <div className="lg:col-span-2 space-y-5">
                <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                      <ImageIcon className="w-4 h-4 text-slate-500" />
                      Submitted Proof Screenshot
                    </h3>
                    {sub.proofImageUrl && (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setLightboxOpen(true)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Full Zoom
                        </button>
                        <a
                          href={sub.proofImageUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 inline-flex items-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          Open
                        </a>
                      </div>
                    )}
                  </div>

                  {sub.proofImageUrl ? (
                    <div
                      className="bg-slate-950 p-3 flex items-center justify-center cursor-zoom-in"
                      onClick={() => setLightboxOpen(true)}
                    >
                      <img
                        src={sub.proofImageUrl}
                        alt={`Proof by ${sub.username}`}
                        className="max-h-[460px] w-auto object-contain rounded-lg"
                      />
                    </div>
                  ) : (
                    <div className="p-10 text-center text-slate-400 bg-slate-50 space-y-1.5">
                      <ImageIcon className="w-8 h-8 mx-auto" />
                      <p className="text-xs font-medium">No screenshot image uploaded.</p>
                    </div>
                  )}

                  <div className="p-5 space-y-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                        Worker Proof Note / Text
                      </p>
                      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-800 whitespace-pre-wrap break-words">
                        {sub.proofNote || "No text note provided."}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="rounded-xl border border-slate-200 p-3">
                        <p className="text-slate-500 flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          Link Clicked At
                        </p>
                        <p className="mt-1 font-semibold text-slate-900">
                          {formatDateTime(sub.clickedAt)}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 p-3">
                        <p className="text-slate-500 flex items-center gap-1.5">
                          <Timer className="w-3.5 h-3.5" />
                          Time Spent vs Minimum Stay
                        </p>
                        <p className="mt-1 font-semibold text-slate-900 flex items-center gap-2">
                          <span>{formatDuration(sub.timeSpentSeconds)}</span>
                          {minStay > 0 && (
                            <span
                              className={`text-[10px] px-1.5 py-0.5 rounded font-bold ${
                                sub.timeSpentSeconds == null
                                  ? "bg-slate-100 text-slate-600"
                                  : stayedEnough
                                  ? "bg-emerald-100 text-emerald-700"
                                  : "bg-rose-100 text-rose-700"
                              }`}
                            >
                              Min {minStay}s
                            </span>
                          )}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 p-3">
                        <p className="text-slate-500 flex items-center gap-1.5">
                          <Globe className="w-3.5 h-3.5" />
                          Submitted IP Address
                        </p>
                        <p className="mt-1 font-mono font-semibold text-slate-900 break-all">
                          {sub.submittedIp || worker?.lastLoginIp || "Not recorded"}
                        </p>
                      </div>
                      <div className="rounded-xl border border-slate-200 p-3">
                        <p className="text-slate-500 flex items-center gap-1.5">
                          <Fingerprint className="w-3.5 h-3.5" />
                          Device Fingerprint
                        </p>
                        <p className="mt-1 font-mono text-[11px] font-semibold text-slate-900 break-all">
                          {sub.deviceFingerprint || worker?.deviceFingerprint || "Not recorded"}
                        </p>
                      </div>
                      {sub.submittedUserAgent && (
                        <div className="sm:col-span-2 rounded-xl border border-slate-200 p-3">
                          <p className="text-slate-500">Browser / Device User-Agent</p>
                          <p className="mt-1 font-mono text-[11px] text-slate-700 break-all">
                            {sub.submittedUserAgent}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>
                </section>

                {/* Task Full Information */}
                <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-slate-900 inline-flex items-center gap-2">
                      <ClipboardCheck className="w-4 h-4 text-emerald-600" />
                      Task Details
                    </h3>
                    {task && (
                      <span
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                          task.isActive
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {task.isActive ? "Active" : "Paused"}
                      </span>
                    )}
                  </div>

                  <div className="space-y-2 text-sm">
                    <p className="font-bold text-slate-900">{task?.title || sub.taskTitle}</p>
                    <p className="text-xs text-slate-500">
                      Category: {CATEGORY_LABELS[task?.category || sub.taskCategory] || "Micro-Work"}
                    </p>
                    <a
                      href={task?.targetUrl || sub.targetUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs text-sky-700 hover:underline break-all"
                    >
                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                      <span>{task?.targetUrl || sub.targetUrl}</span>
                    </a>
                    {task?.description && (
                      <p className="text-xs text-slate-700 pt-1">{task.description}</p>
                    )}
                  </div>

                  {task?.instructions && (
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Instructions Shown to Worker
                      </p>
                      <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 whitespace-pre-wrap">
                        {task.instructions}
                      </div>
                    </div>
                  )}

                  {task && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Reward</p>
                        <p className="font-mono font-bold text-emerald-700 mt-0.5">
                          {formatTaka(task.rewardAmount, sym)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Completed / Max</p>
                        <p className="font-mono font-bold text-slate-900 mt-0.5">
                          {task.completedCount} / {task.maxWorkers > 0 ? task.maxWorkers : "∞"}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Total Clicks</p>
                        <p className="font-mono font-bold text-sky-700 mt-0.5">
                          {task.clickCount}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Daily Repeat</p>
                        <p className="font-bold text-slate-900 mt-0.5">
                          {task.allowDailyRepeat ? "Yes" : "One-time"}
                        </p>
                      </div>
                    </div>
                  )}
                </section>
              </div>

              {/* Right Sidebar: Worker Profile & Track Record */}
              <div className="space-y-5">
                <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex items-center gap-3">
                    {worker?.avatarUrl ? (
                      <img
                        src={worker.avatarUrl}
                        alt={worker.fullName}
                        className="w-12 h-12 rounded-full object-cover border border-slate-200 shrink-0"
                      />
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                        <UserIcon className="w-5 h-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-slate-900 truncate">
                        {worker?.fullName || sub.workerFullName || sub.username}
                      </p>
                      <p className="text-xs text-slate-500 font-mono truncate">@{sub.username}</p>
                      <p className="text-[10px] uppercase font-bold text-slate-600 mt-0.5">
                        Role: {worker?.role || "user"}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2 text-xs text-slate-700 border-t border-slate-100 pt-3">
                    <p className="flex items-center gap-2 break-all">
                      <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{worker?.email || "—"}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>{worker?.phone || "—"}</span>
                    </p>
                    <p className="flex items-center gap-2">
                      <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Joined {formatDateTime(worker?.createdAt)}</span>
                    </p>
                    <p className="flex items-center gap-2 font-mono text-[11px]">
                      <Globe className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Reg IP: {worker?.registeredIp || "—"}</span>
                    </p>
                    <p className="flex items-center gap-2 font-mono text-[11px]">
                      <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <span>Last IP: {worker?.lastLoginIp || "—"}</span>
                    </p>
                  </div>

                  {summary && (
                    <div className="grid grid-cols-2 gap-2.5 border-t border-slate-100 pt-3 text-xs">
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500 flex items-center gap-1">
                          <Wallet className="w-3 h-3" /> Balance
                        </p>
                        <p className="font-mono font-bold text-slate-900 mt-0.5">
                          {formatTaka(summary.balance, sym)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-2.5">
                        <p className="text-emerald-700">Task Earned</p>
                        <p className="font-mono font-bold text-emerald-900 mt-0.5">
                          {formatTaka(summary.totalEarned, sym)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Approved</p>
                        <p className="font-mono font-bold text-emerald-700 mt-0.5">
                          {summary.approvedSubmissions}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Rejected</p>
                        <p className="font-mono font-bold text-rose-700 mt-0.5">
                          {summary.rejectedSubmissions}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Deposited</p>
                        <p className="font-mono font-bold text-slate-900 mt-0.5">
                          {formatTaka(summary.totalDeposited, sym)}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5">
                        <p className="text-slate-500">Withdrawn</p>
                        <p className="font-mono font-bold text-slate-900 mt-0.5">
                          {formatTaka(summary.totalWithdrawn, sym)}
                        </p>
                      </div>
                    </div>
                  )}

                  {worker && onOpenUserDetails && (
                    <button
                      type="button"
                      onClick={() => onOpenUserDetails(worker.id)}
                      className="w-full min-h-[42px] rounded-xl border border-slate-200 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Full User Account Page
                    </button>
                  )}
                </section>
              </div>
            </div>

            {/* Worker's Other Micro-Task Submissions */}
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  Other Proof Submissions by @{sub.username} ({data.otherSubmissions.length})
                </h3>
              </div>
              {data.otherSubmissions.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No other submissions from this worker yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-100 text-slate-500">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Task</th>
                        <th className="px-4 py-2.5 font-semibold">Reward</th>
                        <th className="px-4 py-2.5 font-semibold">Status</th>
                        <th className="px-4 py-2.5 font-semibold">Submitted</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.otherSubmissions.map((item) => (
                        <tr
                          key={item.id}
                          onClick={() => onSelectSubmission(item.id)}
                          className="hover:bg-slate-50 cursor-pointer transition-colors"
                        >
                          <td className="px-4 py-3 font-medium text-slate-900 max-w-xs truncate">
                            {item.taskTitle}
                          </td>
                          <td className="px-4 py-3 font-mono font-semibold text-emerald-700">
                            {formatTaka(item.rewardAmount, sym)}
                          </td>
                          <td className="px-4 py-3">
                            <span
                              className={`px-2 py-0.5 rounded-md font-semibold capitalize ${
                                item.status === "approved"
                                  ? "bg-emerald-100 text-emerald-800"
                                  : item.status === "rejected"
                                  ? "bg-rose-100 text-rose-800"
                                  : "bg-amber-100 text-amber-800"
                              }`}
                            >
                              {item.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                            {formatDateTime(item.createdAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span className="text-sky-700 font-semibold hover:underline">
                              Inspect →
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Audit History Log */}
            <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center gap-2">
                <History className="w-4 h-4 text-slate-500" />
                <h3 className="text-sm font-bold text-slate-900">
                  Review &amp; Account Audit Log ({data.auditLogs.length})
                </h3>
              </div>
              {data.auditLogs.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-500">
                  No audit events recorded yet for this submission or worker.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.auditLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-xs"
                    >
                      <div className="space-y-0.5">
                        <p className="font-mono font-bold text-slate-900">{log.action}</p>
                        <p className="text-slate-600">
                          By <strong>@{log.actorUsername}</strong> · IP {log.ipAddress}
                        </p>
                      </div>
                      <span className="text-slate-500 whitespace-nowrap">
                        {formatDateTime(log.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Full Screenshot Lightbox */}
      {lightboxOpen && sub?.proofImageUrl && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="fixed top-4 right-4 p-2 rounded-full bg-white/15 hover:bg-white/25 text-white cursor-pointer"
            aria-label="Close zoom"
          >
            <X className="w-6 h-6" />
          </button>
          <img
            src={sub.proofImageUrl}
            alt={`Full proof by ${sub.username}`}
            className="max-w-full max-h-[90vh] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        </div>
      )}

      {/* Ban Worker Confirmation Modal */}
      {banModalOpen && worker && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setBanModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h3 className="text-base font-bold text-rose-700 inline-flex items-center gap-2">
                <Ban className="w-4 h-4" />
                Ban Worker @{worker.username}
              </h3>
              <button
                type="button"
                onClick={() => setBanModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ban Reason (shown to user)
                </label>
                <textarea
                  rows={3}
                  value={banReason}
                  onChange={(e) => setBanReason(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-rose-500/20"
                />
              </div>
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={alsoBlockIp}
                  onChange={(e) => setAlsoBlockIp(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300"
                />
                <span>
                  Also block IP address ({sub?.submittedIp || worker.lastLoginIp || worker.registeredIp || "if recorded"}) in Security Room
                </span>
              </label>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setBanModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busyAction === "ban"}
                  onClick={() => void handleBanWorker()}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {busyAction === "ban" ? "Banning..." : "Confirm Ban"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
