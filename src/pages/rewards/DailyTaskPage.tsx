import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CheckSquare,
  ClipboardCheck,
  Clock,
  ExternalLink,
  Eye,
  Globe,
  Image as ImageIcon,
  Play,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Trophy,
  Upload,
  Wallet,
  X,
  XCircle,
} from "lucide-react";
import { motion } from "motion/react";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { formatTaka } from "../../components/LotteryVisuals";
import {
  DailyTaskHeroArt,
  TaskGlobeBadgeIcon,
  TaskProofUploadBadgeIcon,
} from "../../components/rewards/DailyTaskArtwork";
import { useToast } from "../../components/ToastProvider";
import { apiRequest } from "../../lib/api";
import { useRealtimeEvents } from "../../lib/realtime";
import type {
  DailyTaskItem,
  MicroTaskCategory,
  MicroTaskRecord,
  MicroTaskSubmissionRecord,
  PublicMicroTasksResponse,
  PublicUser,
  RewardsOverviewResponse,
} from "../../types/lottery";

interface DailyTaskPageProps {
  user: PublicUser | null;
  currencySymbol: string;
  onBackHome: () => void;
  onOpenShop: () => void;
  onOpenWheel: () => void;
  onRequireAuth: (mode: "login" | "register") => void;
  onUserUpdated: (user: PublicUser) => void;
}

const CATEGORY_TABS: Array<{ id: "all" | MicroTaskCategory; label: string }> = [
  { id: "all", label: "All Jobs" },
  { id: "website_traffic", label: "Website Visit" },
  { id: "youtube", label: "YouTube" },
  { id: "social_media", label: "Social Media" },
  { id: "app_signup", label: "App / Signup" },
  { id: "review_survey", label: "Review / Survey" },
  { id: "other", label: "Other" },
];

function categoryLabel(cat: MicroTaskCategory): string {
  return CATEGORY_TABS.find((c) => c.id === cat)?.label || "Micro-Work";
}

function compressProofImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) {
      reject(new Error("Please upload a valid screenshot image (JPG, PNG, or WebP)."));
      return;
    }
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read screenshot file."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Unsupported image format."));
      img.onload = () => {
        const maxDim = 1280;
        let width = img.width;
        let height = img.height;
        if (width > maxDim || height > maxDim) {
          const ratio = Math.min(maxDim / width, maxDim / height);
          width = Math.max(1, Math.round(width * ratio));
          height = Math.max(1, Math.round(height * ratio));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(String(reader.result || ""));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = String(reader.result || "");
    };
    reader.readAsDataURL(file);
  });
}

export function DailyTaskPage({
  user,
  currencySymbol,
  onBackHome,
  onOpenShop,
  onOpenWheel,
  onRequireAuth,
  onUserUpdated,
}: DailyTaskPageProps) {
  const { showToast } = useToast();
  const sym = currencySymbol || "৳";

  const [activeTab, setActiveTab] = useState<"jobs" | "proofs" | "bonuses">("jobs");
  const [categoryFilter, setCategoryFilter] = useState<"all" | MicroTaskCategory>("all");
  const [searchQuery, setSearchQuery] = useState("");

  // Micro-Work State
  const [microData, setMicroData] = useState<PublicMicroTasksResponse | null>(null);
  const [loadingMicro, setLoadingMicro] = useState(true);

  // Daily Bonuses State
  const [rewards, setRewards] = useState<RewardsOverviewResponse | null>(null);
  const [loadingRewards, setLoadingRewards] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);

  // Task Execution & Proof Upload Modal State
  const [selectedTask, setSelectedTask] = useState<MicroTaskRecord | null>(null);
  const [clickedAtIso, setClickedAtIso] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [proofNote, setProofNote] = useState("");
  const [proofImageDataUrl, setProofImageDataUrl] = useState<string>("");
  const [proofFileName, setProofFileName] = useState<string>("");
  const [submittingProof, setSubmittingProof] = useState(false);

  // Proof Preview Lightbox
  const [previewProof, setPreviewProof] = useState<MicroTaskSubmissionRecord | null>(null);

  const loadMicroTasks = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingMicro(true);
      try {
        const res = await apiRequest<PublicMicroTasksResponse>("/api/micro-tasks");
        setMicroData(res);
      } catch (err: unknown) {
        if (!silent) {
          showToast(
            err instanceof Error ? err.message : "Failed to load micro-work tasks.",
            "error"
          );
        }
      } finally {
        if (!silent) setLoadingMicro(false);
      }
    },
    [showToast]
  );

  const loadBonusTasks = useCallback(async () => {
    setLoadingRewards(true);
    try {
      const res = await apiRequest<RewardsOverviewResponse>("/api/rewards/overview");
      setRewards(res);
    } catch {
      // Keep UI resilient
    } finally {
      setLoadingRewards(false);
    }
  }, []);

  useEffect(() => {
    void loadMicroTasks(false);
    void loadBonusTasks();
  }, [loadMicroTasks, loadBonusTasks, user?.id]);

  useRealtimeEvents(["micro_tasks:updated"], () => {
    void loadMicroTasks(true);
  });

  // Countdown timer after clicking task link
  useEffect(() => {
    if (!selectedTask || !clickedAtIso || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [selectedTask, clickedAtIso, secondsLeft]);

  const openTaskModal = (task: MicroTaskRecord) => {
    setSelectedTask(task);
    setClickedAtIso(null);
    setSecondsLeft(task.minStaySeconds || 0);
    setProofNote("");
    setProofImageDataUrl("");
    setProofFileName("");
  };

  const handleLinkClicked = async (task: MicroTaskRecord) => {
    const nowIso = new Date().toISOString();
    setClickedAtIso(nowIso);
    setSecondsLeft(task.minStaySeconds || 0);
    try {
      await apiRequest(`/api/micro-tasks/${encodeURIComponent(task.id)}/click`, {
        method: "POST",
      });
    } catch {
      // Do not block worker flow if click telemetry fails
    }
  };

  const handleSelectProofFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressProofImage(file);
      setProofImageDataUrl(compressed);
      setProofFileName(file.name);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Invalid screenshot file.", "error");
    }
  };

  const handleSubmitProof = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTask) return;
    if (!user) {
      onRequireAuth("login");
      return;
    }
    if (!clickedAtIso) {
      showToast("Please click the target website link first before uploading your proof.", "error");
      return;
    }
    if (secondsLeft > 0) {
      showToast(
        `Please stay on the website for ${secondsLeft} more seconds before submitting.`,
        "error"
      );
      return;
    }
    if (selectedTask.requireScreenshot && !proofImageDataUrl) {
      showToast("Please upload a screenshot proof image.", "error");
      return;
    }

    setSubmittingProof(true);
    try {
      const res = await apiRequest<{ message: string }>(
        `/api/micro-tasks/${encodeURIComponent(selectedTask.id)}/submit`,
        {
          method: "POST",
          body: {
            proofNote: proofNote.trim(),
            proofImageDataUrl: proofImageDataUrl || undefined,
            clickedAt: clickedAtIso,
          },
        }
      );
      showToast(res.message || "Proof submitted for admin review!", "success");
      setSelectedTask(null);
      await loadMicroTasks(true);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not submit proof.", "error");
    } finally {
      setSubmittingProof(false);
    }
  };

  const handleClaimBonus = async (task: DailyTaskItem) => {
    if (!user) {
      onRequireAuth("login");
      return;
    }
    setClaimingId(task.id);
    try {
      const res = await apiRequest<{ message: string; user: PublicUser }>(
        `/api/rewards/tasks/${encodeURIComponent(task.id)}/claim`,
        { method: "POST" }
      );
      onUserUpdated(res.user);
      showToast(res.message, "success");
      await loadBonusTasks();
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Could not claim bonus.", "error");
    } finally {
      setClaimingId(null);
    }
  };

  const filteredJobs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return (microData?.tasks || []).filter((t) => {
      if (categoryFilter !== "all" && t.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        (t.description || "").toLowerCase().includes(q) ||
        t.instructions.toLowerCase().includes(q)
      );
    });
  }, [microData?.tasks, categoryFilter, searchQuery]);

  const bonusTasks = rewards?.dailyTasks || [];
  const bonusReadyCount = bonusTasks.filter((t) => t.eligible && !t.claimedToday).length;
  const microSummary = microData?.summary;

  return (
    <div className="min-h-screen bg-[#060926] text-white relative overflow-x-clip pb-28 md:pb-12">
      {/* Ambient Royal Violet & Electric Blue Aurora Backdrop */}
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-24 -left-20 w-[420px] h-[420px] rounded-full bg-[#4F46E5]/20 blur-[110px]" />
        <div className="absolute top-24 -right-24 w-[440px] h-[440px] rounded-full bg-[#9333EA]/22 blur-[120px]" />
        <div className="absolute bottom-10 left-1/3 w-[380px] h-[280px] rounded-full bg-[#2563EB]/15 blur-[110px]" />
      </div>

      <main className="relative z-10 max-w-6xl mx-auto px-3.5 sm:px-6 lg:px-8 pt-4 sm:pt-7 space-y-5">
        {/* Top Translucent Action Pill Bar */}
        <div className="rounded-full bg-[#0C1245]/85 border border-indigo-400/25 px-3 sm:px-4 py-2 backdrop-blur-md shadow-[0_8px_22px_rgba(6,10,45,0.45)] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={onBackHome}
            className="min-h-[34px] inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-white hover:text-[#FACC15] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <span className="w-7 h-7 rounded-full bg-indigo-500/25 border border-indigo-300/35 flex items-center justify-center shrink-0">
              <ArrowLeft className="w-3.5 h-3.5" />
            </span>
            <span>Back to Home</span>
          </button>

          <span aria-hidden="true" className="text-indigo-300/35 select-none shrink-0">
            |
          </span>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadMicroTasks(false)}
              className="min-h-[34px] px-3 sm:px-4 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(250,204,21,0.3)]"
            >
              <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${loadingMicro ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </button>

            <span aria-hidden="true" className="text-indigo-300/35 select-none">
              |
            </span>

            <button
              type="button"
              onClick={onOpenWheel}
              className="min-h-[34px] px-3 sm:px-4 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] hover:brightness-105 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shadow-[0_4px_14px_rgba(250,204,21,0.3)]"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>Lucky Wheel</span>
            </button>

            <button
              type="button"
              onClick={onOpenShop}
              className="hidden sm:inline-flex min-h-[34px] px-3.5 rounded-full bg-white/10 hover:bg-white/15 border border-indigo-300/30 text-white text-xs font-bold items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#34D399]" />
              <span>Shop</span>
            </button>
          </div>
        </div>

        {/* Hero Glass Card */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="relative rounded-[28px] border border-cyan-400/45 bg-gradient-to-br from-[#0B154D]/95 via-[#171263]/95 to-[#220E5E]/95 shadow-[0_0_36px_rgba(99,102,241,0.3)] overflow-hidden p-4 sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-16 -right-16 w-64 h-64 rounded-full bg-fuchsia-500/25 blur-3xl"
          />

          <div className="relative z-10 flex items-center justify-between gap-2 sm:gap-6">
            <div className="space-y-2.5 min-w-0 flex-1">
              <div className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-[#FACC15]">
                <ClipboardCheck className="w-4 h-4 shrink-0" />
                <span>Micro-Work &amp; Daily Task Center</span>
              </div>

              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-[1.12] text-white">
                Complete Micro-Work Tasks &amp; Upload Proof to{" "}
                <span className="text-[#FACC15]">Earn</span>
              </h1>

              <p className="text-xs sm:text-[15px] text-indigo-100/90 leading-relaxed max-w-2xl">
                Visit sponsor websites, follow task instructions, and upload your screenshot proof.
                Once approved by admin, rewards are credited directly to your{" "}
                <span className="text-[#FACC15] font-bold">Main Wallet</span>.
              </p>
            </div>

            <div className="shrink-0 -mr-1 sm:mr-0">
              <DailyTaskHeroArt className="w-32 h-32 sm:w-44 sm:h-44 lg:w-48 lg:h-48 drop-shadow-[0_10px_24px_rgba(168,85,247,0.45)]" />
            </div>
          </div>
        </motion.section>

        {/* 3-Column Status Strip: Available | Pending | Earned */}
        <section className="rounded-[24px] border border-cyan-400/40 bg-gradient-to-r from-[#0B144A]/95 via-[#10185B]/95 to-[#0D144D]/95 px-2 sm:px-6 py-3.5 sm:py-4 shadow-[0_0_28px_rgba(37,99,235,0.22)] grid grid-cols-3 divide-x divide-indigo-300/20">
          <div className="px-2 sm:px-4 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(37,99,235,0.45)]">
              <Play className="w-4 h-4 sm:w-5 sm:h-5 fill-current ml-0.5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-medium text-indigo-200/85 truncate">
                Available
              </div>
              <div className="text-lg sm:text-2xl font-extrabold font-mono text-white tabular-nums leading-tight">
                {microSummary?.availableCount ?? 0}
              </div>
            </div>
          </div>

          <div className="px-2 sm:px-4 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-amber-400/15 border-2 border-[#FACC15] text-[#FACC15] flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(250,204,21,0.28)]">
              <Clock className="w-4 h-4 sm:w-5 sm:h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-medium text-indigo-200/85 truncate">
                Pending
              </div>
              <div className="text-lg sm:text-2xl font-extrabold font-mono text-[#FACC15] tabular-nums leading-tight">
                {microSummary?.pendingCount ?? 0}
              </div>
            </div>
          </div>

          <div className="px-2 sm:px-4 flex items-center justify-center sm:justify-start gap-2.5 sm:gap-3.5">
            <div className="w-9 h-9 sm:w-11 sm:h-11 rounded-full bg-gradient-to-br from-[#34D399] to-[#16A34A] text-white flex items-center justify-center shrink-0 shadow-[0_4px_14px_rgba(34,197,94,0.4)]">
              <Check className="w-4 h-4 sm:w-5 sm:h-5 stroke-[3]" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] sm:text-xs font-medium text-indigo-200/85 truncate">
                Earned
              </div>
              <div className="text-lg sm:text-2xl font-extrabold font-mono text-[#34D399] tabular-nums leading-tight truncate">
                {formatTaka(microSummary?.totalEarned ?? 0, sym)}
              </div>
            </div>
          </div>
        </section>

        {/* Signed-in Worker Wallet Strip */}
        {user && (
          <div className="rounded-2xl border border-indigo-400/25 bg-[#0C1245]/85 px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-indigo-100">
              <Wallet className="w-4 h-4 text-[#34D399] shrink-0" />
              <span>
                Worker <strong className="text-white">@{user.username}</strong> · Main Wallet:{" "}
                <strong className="font-mono text-[#FACC15] tabular-nums">
                  {formatTaka(user.balance, sym)}
                </strong>
              </span>
            </div>
            <span className="font-mono text-xs text-indigo-200/80 tabular-nums">
              Approved Proofs: {microSummary?.approvedCount ?? 0}
            </span>
          </div>
        )}

        {/* Section Header + Hub Switcher */}
        <div className="space-y-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="w-1.5 h-6 rounded-full bg-gradient-to-b from-[#A855F7] to-[#6366F1]" />
              <Trophy className="w-5 h-5 text-[#FACC15] shrink-0" />
              <h2 className="text-lg sm:text-xl font-extrabold text-white">
                {activeTab === "jobs"
                  ? "Available Tasks"
                  : activeTab === "proofs"
                  ? "My Submitted Proofs"
                  : "Daily Bonus Missions"}
              </h2>
            </div>

            <button
              type="button"
              onClick={() => {
                setActiveTab("jobs");
                setCategoryFilter("all");
                setSearchQuery("");
              }}
              className="min-h-[36px] px-4 rounded-full bg-gradient-to-r from-[#4C1D95] to-[#6D28D9] border border-violet-400/45 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer hover:brightness-110 transition-all whitespace-nowrap shrink-0"
            >
              <span>View All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Primary Hub Tabs + Search */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex rounded-xl border border-indigo-400/25 bg-[#0C1245]/90 p-1 self-start overflow-x-auto max-w-full no-scrollbar gap-1">
              <button
                type="button"
                onClick={() => setActiveTab("jobs")}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === "jobs"
                    ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm"
                    : "text-indigo-200/80 hover:text-white"
                }`}
              >
                Micro-Work Jobs ({microData?.tasks.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("proofs")}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === "proofs"
                    ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm"
                    : "text-indigo-200/80 hover:text-white"
                }`}
              >
                My Proofs ({microData?.mySubmissions.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("bonuses")}
                className={`min-h-[38px] px-3.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors cursor-pointer inline-flex items-center gap-1.5 ${
                  activeTab === "bonuses"
                    ? "bg-gradient-to-r from-[#6D28D9] to-[#4F46E5] text-white shadow-sm"
                    : "text-indigo-200/80 hover:text-white"
                }`}
              >
                <span>Daily Bonuses</span>
                {user && bonusReadyCount > 0 && (
                  <span className="px-1.5 py-0.5 rounded-full bg-emerald-500 text-white font-mono text-[10px]">
                    {bonusReadyCount}
                  </span>
                )}
              </button>
            </div>

            {activeTab === "jobs" && (
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-indigo-300/70 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search micro-work jobs..."
                  className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-indigo-400/30 bg-[#0C1245]/90 text-xs sm:text-sm text-white placeholder:text-indigo-300/60 focus:outline-none focus:ring-2 focus:ring-violet-400/50"
                />
              </div>
            )}
          </div>
        </div>

        {/* TAB 1: MICRO-WORK JOBS */}
        {activeTab === "jobs" && (
          <div className="space-y-4">
            {/* Category Filter Bar */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
              {CATEGORY_TABS.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setCategoryFilter(cat.id)}
                  className={`min-h-[36px] px-3.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                    categoryFilter === cat.id
                      ? "bg-[#FACC15] text-slate-950 font-extrabold shadow-[0_4px_12px_rgba(250,204,21,0.3)]"
                      : "bg-[#0C1245]/90 border border-indigo-400/25 text-indigo-200 hover:text-white"
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {loadingMicro && !microData ? (
              <div className="space-y-3.5">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className="h-28 rounded-[24px] border border-indigo-400/20 bg-[#0E1652]/80 animate-pulse"
                  />
                ))}
              </div>
            ) : filteredJobs.length === 0 ? (
              <div className="rounded-[24px] border border-indigo-400/25 bg-[#0B103B]/95 p-10 text-center space-y-2.5">
                <Globe className="w-10 h-10 text-indigo-300/60 mx-auto" />
                <h3 className="text-base font-bold text-white">
                  No micro-work jobs available right now
                </h3>
                <p className="text-xs sm:text-sm text-indigo-200/75 max-w-md mx-auto leading-relaxed">
                  Check back soon for new website traffic and micro-work tasks posted by the admin,
                  or switch to the Daily Bonuses tab to claim instant missions.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5 sm:gap-4">
                {filteredJobs.map((task, idx) => {
                  const latest = task.myLatestSubmission;
                  const isPaid = latest?.status === "approved" && !task.canSubmitNow;
                  const isPending = latest?.status === "pending";
                  const isFull = task.remainingSlots !== null && task.remainingSlots <= 0;
                  const buttonLabel = !user
                    ? "Sign In"
                    : isPending
                    ? "In Review"
                    : isPaid
                    ? "Paid"
                    : isFull
                    ? "Slots Full"
                    : latest?.status === "rejected"
                    ? "Resubmit"
                    : "Start Task";

                  const isWebsiteTask =
                    task.category === "website_traffic" || !task.requireScreenshot;

                  return (
                    <motion.article
                      key={task.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.25) }}
                      className="rounded-[24px] border border-violet-400/45 bg-gradient-to-r from-[#0E1652]/95 via-[#151864]/95 to-[#1B125E]/95 p-4 shadow-[0_8px_24px_rgba(79,70,229,0.22)] flex flex-col justify-between gap-3"
                    >
                      <div className="flex items-center justify-between gap-3 sm:gap-4">
                        {/* Left Circular Glowing Icon Badge */}
                        <div
                          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full flex items-center justify-center shrink-0 border ${
                            isWebsiteTask
                              ? "bg-[#091C5A] border-cyan-400/40 shadow-[0_0_20px_rgba(56,189,248,0.28)]"
                              : "bg-[#1A145E] border-violet-400/40 shadow-[0_0_20px_rgba(167,139,250,0.28)]"
                          }`}
                        >
                          {isWebsiteTask ? (
                            <TaskGlobeBadgeIcon className="w-8 h-8 sm:w-9 sm:h-9" />
                          ) : (
                            <TaskProofUploadBadgeIcon className="w-8 h-8 sm:w-9 sm:h-9" />
                          )}
                        </div>

                        {/* Middle Content */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <h3 className="text-sm sm:text-base font-extrabold text-white leading-snug line-clamp-1">
                            {task.title}
                          </h3>
                          <p className="text-xs text-indigo-200/80 line-clamp-2 leading-relaxed">
                            {task.description || task.instructions}
                          </p>

                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#241664] border border-violet-400/40 px-2.5 py-0.5 text-xs font-extrabold text-white font-mono tabular-nums">
                              <span className="w-4 h-4 rounded-full bg-gradient-to-br from-[#FEF08A] to-[#D97706] text-slate-950 text-[10px] font-black flex items-center justify-center">
                                {sym}
                              </span>
                              <span>{formatTaka(task.rewardAmount, sym)}</span>
                            </span>

                            <span className="text-[11px] font-mono text-indigo-200/75 tabular-nums">
                              {task.minStaySeconds}s stay ·{" "}
                              {task.remainingSlots === null
                                ? `${task.completedCount} done`
                                : `${task.remainingSlots} left`}
                            </span>
                          </div>
                        </div>

                        {/* Right Action Button */}
                        <button
                          type="button"
                          disabled={Boolean(user && !task.canSubmitNow)}
                          onClick={() => {
                            if (!user) {
                              onRequireAuth("login");
                              return;
                            }
                            openTaskModal(task);
                          }}
                          className={`min-h-[42px] px-3.5 sm:px-4 rounded-full text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer transition-all disabled:opacity-60 disabled:cursor-not-allowed ${
                            isPaid
                              ? "bg-emerald-500/20 border border-emerald-400/45 text-emerald-300"
                              : isPending
                              ? "bg-amber-400/20 border border-amber-400/45 text-[#FACC15]"
                              : "bg-gradient-to-r from-[#6D28D9] to-[#7C3AED] hover:brightness-110 text-white shadow-[0_6px_18px_rgba(124,58,237,0.45)]"
                          }`}
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          <span>{buttonLabel}</span>
                        </button>
                      </div>

                      {latest?.status === "rejected" && latest.adminNote && (
                        <div className="rounded-xl bg-rose-950/70 border border-rose-400/40 px-3 py-2 text-xs text-rose-200">
                          <strong>Previous proof rejected:</strong> {latest.adminNote}
                        </div>
                      )}
                    </motion.article>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* TAB 2: MY PROOFS */}
        {activeTab === "proofs" && (
          <div className="rounded-[24px] border border-indigo-400/25 bg-[#0B103B]/95 overflow-hidden shadow-[0_12px_32px_rgba(4,7,32,0.5)]">
            {!user ? (
              <div className="p-10 text-center space-y-3">
                <p className="text-sm font-bold text-white">
                  Sign in to view your submitted proofs
                </p>
                <button
                  type="button"
                  onClick={() => onRequireAuth("login")}
                  className="min-h-[44px] px-6 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 text-xs font-extrabold cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : (microData?.mySubmissions || []).length === 0 ? (
              <div className="p-10 text-center space-y-2">
                <ClipboardCheck className="w-9 h-9 text-indigo-300/60 mx-auto" />
                <p className="text-sm font-bold text-white">No proofs submitted yet</p>
                <p className="text-xs text-indigo-200/75">
                  Complete any job from the Micro-Work Jobs tab and upload your screenshot proof to
                  earn.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-white/10">
                {microData!.mySubmissions.map((sub) => (
                  <div
                    key={sub.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="flex items-start gap-3.5 min-w-0">
                      {sub.proofImageUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewProof(sub)}
                          className="relative w-16 h-16 rounded-xl overflow-hidden border border-indigo-400/35 bg-[#070B2B] shrink-0 group cursor-pointer"
                        >
                          <img
                            src={sub.proofImageUrl}
                            alt="Submitted proof"
                            className="w-full h-full object-cover"
                          />
                          <span className="absolute inset-0 bg-slate-950/50 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity">
                            <Eye className="w-4 h-4" />
                          </span>
                        </button>
                      ) : (
                        <div className="w-16 h-16 rounded-xl border border-indigo-400/30 bg-[#070B2B] shrink-0 flex items-center justify-center text-indigo-300/60">
                          <ImageIcon className="w-5 h-5" />
                        </div>
                      )}

                      <div className="min-w-0 space-y-1">
                        <h3 className="text-sm font-bold text-white truncate">{sub.taskTitle}</h3>
                        {sub.proofNote && (
                          <p className="text-xs text-indigo-200/80 line-clamp-2">{sub.proofNote}</p>
                        )}
                        <p className="text-[11px] font-mono text-indigo-300/65">
                          Submitted {new Date(sub.createdAt).toLocaleString()}
                        </p>
                        {sub.adminNote && (
                          <p className="text-xs text-indigo-100 bg-[#070B2B] border border-indigo-400/25 rounded-lg px-2.5 py-1.5 mt-1">
                            <strong>Admin note:</strong> {sub.adminNote}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0">
                      <span className="font-mono text-sm font-bold text-[#34D399] tabular-nums">
                        +{formatTaka(sub.rewardAmount, sym)}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold capitalize border ${
                          sub.status === "approved"
                            ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-300"
                            : sub.status === "rejected"
                            ? "bg-rose-500/20 border-rose-400/40 text-rose-300"
                            : "bg-amber-400/20 border-amber-400/40 text-[#FACC15]"
                        }`}
                      >
                        {sub.status === "approved" && <CheckCircle2 className="w-3.5 h-3.5" />}
                        {sub.status === "rejected" && <XCircle className="w-3.5 h-3.5" />}
                        {sub.status === "pending" && <Clock className="w-3.5 h-3.5" />}
                        {sub.status === "approved" ? "Approved & Paid" : sub.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: DAILY BONUSES */}
        {activeTab === "bonuses" && (
          <div className="space-y-4">
            {loadingRewards && !rewards ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {[0, 1, 2, 3].map((idx) => (
                  <div
                    key={idx}
                    className="h-40 rounded-[24px] border border-indigo-400/20 bg-[#0E1652]/80 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {bonusTasks.map((task) => (
                  <article
                    key={task.id}
                    className="rounded-[24px] border border-violet-400/35 bg-gradient-to-br from-[#0E1652]/95 to-[#1B125E]/95 p-5 flex flex-col justify-between gap-4 shadow-[0_8px_24px_rgba(79,70,229,0.2)]"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-xs">
                          <span className="font-mono font-bold text-[#34D399] tabular-nums">
                            +{formatTaka(task.rewardAmount, sym)}
                            {task.rewardSpins > 0 ? ` + ${task.rewardSpins} Spin` : ""}
                          </span>
                          <span className="text-indigo-300/50">·</span>
                          <span className="font-mono text-indigo-200/80">{task.progressLabel}</span>
                        </div>
                        <h3 className="mt-1.5 text-base font-extrabold text-white">{task.title}</h3>
                        <p className="mt-1 text-xs sm:text-sm text-indigo-200/80">
                          {task.description}
                        </p>
                      </div>
                      {task.claimedToday && (
                        <CheckSquare className="w-5 h-5 text-[#34D399] shrink-0" />
                      )}
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-white/10">
                      <span className="text-xs text-indigo-200/75">
                        {!user
                          ? "Sign in to claim"
                          : task.claimedToday
                          ? "Credited today"
                          : task.eligible
                          ? "Ready to claim"
                          : "Complete requirement to unlock"}
                      </span>
                      <button
                        type="button"
                        disabled={
                          Boolean(user && (!task.eligible || task.claimedToday)) ||
                          claimingId === task.id
                        }
                        onClick={() => void handleClaimBonus(task)}
                        className={`min-h-[40px] px-4 rounded-full text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                          task.claimedToday
                            ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/40"
                            : "bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950"
                        }`}
                      >
                        {claimingId === task.id
                          ? "Claiming..."
                          : !user
                          ? "Sign In"
                          : task.claimedToday
                          ? "Claimed Today"
                          : task.eligible
                          ? "Claim Bonus"
                          : "Pending"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* 2-STEP TASK EXECUTION & PROOF UPLOAD MODAL */}
      {selectedTask && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030516]/80 backdrop-blur-sm p-3.5 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-xl rounded-[26px] bg-[#0B103B] border border-violet-400/45 text-white shadow-[0_20px_60px_rgba(4,7,32,0.85)] overflow-hidden my-6">
            <div className="px-5 py-4 bg-gradient-to-r from-[#13195C] to-[#241264] border-b border-white/10 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-mono uppercase tracking-wider text-[#FACC15]">
                  {categoryLabel(selectedTask.category)} · Reward{" "}
                  {formatTaka(selectedTask.rewardAmount, sym)}
                </p>
                <h3 className="text-base font-extrabold truncate mt-0.5 text-white">
                  {selectedTask.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedTask(null)}
                className="p-2 rounded-full text-indigo-200 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitProof}
              className="p-4 sm:p-5 space-y-4 max-h-[80vh] overflow-y-auto"
            >
              {/* Instructions Box */}
              <div className="rounded-2xl bg-[#070B2B] border border-indigo-400/25 p-4 space-y-1.5">
                <p className="text-xs font-bold uppercase tracking-wider text-[#FACC15]">
                  Task Instructions
                </p>
                <p className="text-sm text-indigo-100 whitespace-pre-line leading-relaxed">
                  {selectedTask.instructions}
                </p>
              </div>

              {/* Step 1: Open Website Link */}
              <div className="rounded-2xl border border-indigo-400/25 bg-[#0E154E]/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">
                    Step 1: Visit Target Website
                  </span>
                  {clickedAtIso ? (
                    secondsLeft > 0 ? (
                      <span className="font-mono text-xs font-bold text-[#FACC15] tabular-nums">
                        Stay {secondsLeft}s...
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#34D399]">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Visit Verified
                      </span>
                    )
                  ) : (
                    <span className="text-xs text-indigo-200/75">
                      Min stay: {selectedTask.minStaySeconds}s
                    </span>
                  )}
                </div>

                <a
                  href={selectedTask.targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => void handleLinkClicked(selectedTask)}
                  className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-full bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:brightness-110 text-white text-sm font-bold transition-all shadow-[0_6px_18px_rgba(14,165,233,0.35)]"
                >
                  <ExternalLink className="w-4 h-4" />
                  <span>{clickedAtIso ? "Open Website Link Again" : "Click to Visit Website"}</span>
                </a>
                <p className="text-[11px] font-mono text-indigo-300/70 truncate">
                  {selectedTask.targetUrl}
                </p>
              </div>

              {/* Step 2: Upload Proof Screenshot & Note */}
              <div className="rounded-2xl border border-indigo-400/25 bg-[#0E154E]/80 p-4 space-y-3">
                <span className="block text-xs font-bold text-white">
                  Step 2: Upload Screenshot Proof{" "}
                  {selectedTask.requireScreenshot ? "*" : "(Optional)"}
                </span>

                <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-violet-400/45 hover:border-[#FACC15]/70 bg-[#070B2B]/80 p-4 text-center cursor-pointer transition-colors">
                  <Upload className="w-5 h-5 text-[#FACC15]" />
                  <span className="text-xs font-semibold text-white">
                    {proofFileName
                      ? `Selected: ${proofFileName}`
                      : "Click to choose screenshot image"}
                  </span>
                  <span className="text-[11px] text-indigo-300/75">
                    JPG, PNG, or WebP (auto-compressed)
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleSelectProofFile}
                    className="hidden"
                  />
                </label>

                {proofImageDataUrl && (
                  <div className="relative rounded-xl overflow-hidden border border-indigo-400/35 bg-[#050822] max-h-48 flex items-center justify-center">
                    <img
                      src={proofImageDataUrl}
                      alt="Proof preview"
                      className="max-h-48 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setProofImageDataUrl("");
                        setProofFileName("");
                      }}
                      className="absolute top-2 right-2 p-1.5 rounded-full bg-slate-950/80 text-white hover:bg-rose-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold text-indigo-200 mb-1">
                    Proof Note / Username / Details (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={proofNote}
                    onChange={(e) => setProofNote(e.target.value)}
                    placeholder="Add any requested confirmation text, username, or timestamp..."
                    className="w-full px-3 py-2 rounded-xl border border-indigo-400/30 bg-[#070B2B] text-sm text-white placeholder:text-indigo-300/50 focus:outline-none focus:ring-2 focus:ring-violet-400/50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setSelectedTask(null)}
                  className="min-h-[44px] px-4 rounded-full border border-indigo-400/35 text-xs font-semibold text-indigo-100 hover:bg-white/10 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingProof || !clickedAtIso || secondsLeft > 0}
                  className="min-h-[44px] px-6 rounded-full bg-gradient-to-r from-[#FACC15] to-[#F59E0B] text-slate-950 text-xs font-extrabold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-[0_6px_18px_rgba(250,204,21,0.3)]"
                >
                  {submittingProof
                    ? "Submitting..."
                    : !clickedAtIso
                    ? "Click Website Link First"
                    : secondsLeft > 0
                    ? `Wait ${secondsLeft}s to Submit`
                    : "Submit Proof"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SUBMITTED PROOF IMAGE PREVIEW LIGHTBOX */}
      {previewProof && previewProof.proofImageUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#030516]/85 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setPreviewProof(null)}
        >
          <div
            className="w-full max-w-2xl rounded-2xl bg-[#0B103B] border border-indigo-400/35 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <p className="text-sm font-bold text-white truncate">{previewProof.taskTitle}</p>
              <button
                type="button"
                onClick={() => setPreviewProof(null)}
                className="p-1.5 rounded-lg text-indigo-200 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-[#050822] p-3 flex items-center justify-center max-h-[70vh] overflow-auto">
              <img
                src={previewProof.proofImageUrl}
                alt="Proof screenshot"
                className="max-w-full max-h-[65vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
