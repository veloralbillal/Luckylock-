import {
  ArrowRight,
  Calculator,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  EyeOff,
  Gift,
  Lock,
  LogIn,
  Mail,
  Phone,
  RefreshCw,
  ShieldCheck,
  User,
  UserPlus,
  X,
  Zap,
} from "lucide-react";
import React, { useCallback, useEffect, useState } from "react";
import { AuthCrownIcon, AuthHeroGiftArt, AuthHeroTicketsArt } from "../components/auth/AuthArtwork";
import { useToast } from "../components/ToastProvider";
import { apiRequest, setStoredToken } from "../lib/api";
import type { PublicUser, SiteSettings } from "../types/lottery";

interface AuthModalProps {
  open: boolean;
  initialMode: "login" | "register";
  initialRegisterMethod?: "one_click" | "manual";
  lockedReferralCode?: string | null;
  siteName?: string;
  signupBonusEnabled?: boolean;
  signupBonus?: number;
  currencySymbol?: string;
  securityFlags?: SiteSettings["securityFlags"];
  referralFlags?: SiteSettings["referralFlags"];
  onClose: () => void;
  onAuthenticated: (user: PublicUser) => void;
}

interface GeneratedCredentials {
  username: string;
  password: string;
  createdAt: string;
  siteName: string;
}

interface CaptchaState {
  captchaId: string;
  question: string;
}

function BackdropAurora() {
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
      <div className="absolute -top-28 -left-24 h-80 w-80 rounded-full bg-violet-600/35 blur-[110px]" />
      <div className="absolute -top-20 -right-24 h-80 w-80 rounded-full bg-blue-500/30 blur-[110px]" />
      <div className="absolute bottom-[-80px] left-1/4 h-96 w-96 rounded-full bg-purple-700/30 blur-[120px]" />
      <div className="absolute bottom-[-40px] right-[-60px] h-80 w-80 rounded-full bg-indigo-600/30 blur-[110px]" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(56,189,248,0.08),transparent_52%)]" />
    </div>
  );
}

export function AuthModal({
  open,
  initialMode,
  initialRegisterMethod,
  lockedReferralCode,
  siteName = "Lottery Winner",
  signupBonusEnabled,
  signupBonus,
  currencySymbol = "৳",
  securityFlags,
  referralFlags,
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const { showToast } = useToast();
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [registerMethod, setRegisterMethod] = useState<"one_click" | "manual">("one_click");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  // Login fields
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  // Manual Register fields
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");

  // Privacy Policy & Math Captcha
  const [privacyAccepted, setPrivacyAccepted] = useState(false);
  const [showPrivacyDetails, setShowPrivacyDetails] = useState(false);
  const [captcha, setCaptcha] = useState<CaptchaState | null>(null);
  const [captchaAnswer, setCaptchaAnswer] = useState("");
  const [captchaLoading, setCaptchaLoading] = useState(false);

  // 1-Click Created Credentials Popup State
  const [createdCredentials, setCreatedCredentials] = useState<GeneratedCredentials | null>(null);
  const [createdUser, setCreatedUser] = useState<PublicUser | null>(null);
  const [copiedField, setCopiedField] = useState<"username" | "password" | "both" | null>(null);
  const [downloadedTxt, setDownloadedTxt] = useState(false);

  // Referral Code state
  const [referralCode, setReferralCode] = useState("");
  const [referralLocked, setReferralLocked] = useState(false);
  const [referralStatus, setReferralStatus] = useState<{
    state: "idle" | "checking" | "valid" | "invalid";
    message: string;
  }>({ state: "idle", message: "" });

  const oneClickAllowed = securityFlags?.oneClickRegistrationEnabled !== false;
  const requirePrivacy = securityFlags?.requirePrivacyConsent !== false;
  const requireRegisterCaptcha = securityFlags?.requireRegisterCaptcha !== false;
  const requireLoginCaptcha = securityFlags?.requireLoginCaptcha !== false;
  const maxAccountsPerIp = securityFlags?.maxAccountsPerIp ?? 1;
  const referralProgramEnabled = referralFlags?.enabled !== false;

  const brandWords = (siteName || "Lottery Winner").trim().split(/\s+/);
  const brandFirst = brandWords[0] || "Lottery";
  const brandRest = brandWords.slice(1).join(" ");

  const loadCaptcha = useCallback(async () => {
    setCaptchaLoading(true);
    setCaptchaAnswer("");
    try {
      const res = await apiRequest<{ captchaId: string; question: string }>("/api/auth/captcha");
      setCaptcha({ captchaId: res.captchaId, question: res.question });
    } catch {
      setCaptcha(null);
    } finally {
      setCaptchaLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      const preferredMethod =
        !oneClickAllowed
          ? "manual"
          : initialRegisterMethod === "manual"
            ? "manual"
            : "one_click";
      setRegisterMethod(preferredMethod);
      setShowPassword(false);
      setErrorMsg("");
      setPrivacyAccepted(false);
      setShowPrivacyDetails(false);
      setCreatedCredentials(null);
      setCreatedUser(null);
      setDownloadedTxt(false);
      try {
        const cleanPropCode = (lockedReferralCode || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
          .slice(0, 24);
        const pendingRef = (localStorage.getItem("lw_pending_ref_code") || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
          .slice(0, 24);
        const pendingLocked = localStorage.getItem("lw_pending_ref_locked") === "1";
        const resolvedCode = cleanPropCode || pendingRef;
        const shouldLock = Boolean(cleanPropCode || (pendingLocked && pendingRef));
        setReferralCode(resolvedCode);
        setReferralLocked(shouldLock);
      } catch {
        const cleanPropCode = (lockedReferralCode || "")
          .trim()
          .toUpperCase()
          .replace(/[^A-Z0-9_-]/g, "")
          .slice(0, 24);
        setReferralCode(cleanPropCode);
        setReferralLocked(Boolean(cleanPropCode));
      }
      void loadCaptcha();
    }
  }, [open, initialMode, initialRegisterMethod, lockedReferralCode, oneClickAllowed, loadCaptcha]);

  useEffect(() => {
    if (!open || mode !== "register" || !referralProgramEnabled) return;
    const clean = referralCode.trim().toUpperCase();
    if (!clean) {
      setReferralStatus({ state: "idle", message: "" });
      return;
    }
    if (clean.length < 3) {
      setReferralStatus({ state: "idle", message: "" });
      return;
    }
    let cancelled = false;
    setReferralStatus({ state: "checking", message: "Checking referral code..." });
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<{
          valid: boolean;
          referrerUsername?: string;
          inviteeBonus?: number;
          currencySymbol?: string;
          message?: string;
        }>(`/api/referrals/validate/${encodeURIComponent(clean)}`);
        if (cancelled) return;
        if (res.valid) {
          const extra =
            res.inviteeBonus && res.inviteeBonus > 0
              ? ` (+${res.currencySymbol || currencySymbol}${res.inviteeBonus} extra bonus)`
              : "";
          setReferralStatus({
            state: "valid",
            message: `Valid invite from @${res.referrerUsername}${extra}`,
          });
        } else {
          setReferralStatus({
            state: "invalid",
            message: res.message || "Referral code not found.",
          });
        }
      } catch {
        if (!cancelled) {
          setReferralStatus({ state: "idle", message: "" });
        }
      }
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [open, mode, referralCode, referralProgramEnabled, currencySymbol]);

  if (!open) return null;

  const handleCopyText = async (field: "username" | "password" | "both", text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField((prev) => (prev === field ? null : prev)), 1600);
    } catch {
      // Ignore restricted clipboard
    }
  };

  const handleDownloadCredentialsTxt = () => {
    if (!createdCredentials) return;
    const lines = [
      "====================================================",
      `  ${createdCredentials.siteName || siteName} — 1-CLICK ACCOUNT CREDENTIALS`,
      "====================================================",
      "",
      `Username : ${createdCredentials.username}`,
      `Password : ${createdCredentials.password}`,
      `Created  : ${new Date(createdCredentials.createdAt).toLocaleString()}`,
      "",
      "SECURITY NOTICE:",
      "- Keep this file safe and never share your password.",
      "- Only 1 account per IP/device is permitted by platform policy.",
      "====================================================",
      "",
    ].join("\n");
    const blob = new Blob([lines], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${createdCredentials.username}-credentials.txt`;
    a.click();
    URL.revokeObjectURL(url);
    setDownloadedTxt(true);
    showToast("Credentials saved as .txt file.", "success");
  };

  const handleFinishOneClick = () => {
    const userToNotify = createdUser;
    setCreatedCredentials(null);
    setCreatedUser(null);
    if (userToNotify) {
      onAuthenticated(userToNotify);
    }
    onClose();
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (requireLoginCaptcha && (!captcha || !captchaAnswer.trim())) {
      setErrorMsg("Please solve the math security question to sign in.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>("/api/auth/login", {
        method: "POST",
        body: {
          identifier,
          password,
          captchaId: captcha?.captchaId,
          captchaAnswer: captchaAnswer.trim(),
        },
      });
      setStoredToken(res.token);
      showToast(`Signed in as ${res.user.username}.`, "success");
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Sign in failed.");
      void loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  const handleOneClickRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (requirePrivacy && !privacyAccepted) {
      setErrorMsg("Please tick the Privacy Policy checkbox to continue.");
      return;
    }
    if (requireRegisterCaptcha && (!captcha || !captchaAnswer.trim())) {
      setErrorMsg("Please solve the math security question before creating an account.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{
        token: string;
        user: PublicUser;
        generatedCredentials: GeneratedCredentials;
      }>("/api/auth/one-click-register", {
        method: "POST",
        body: {
          privacyAccepted,
          captchaId: captcha?.captchaId,
          captchaAnswer: captchaAnswer.trim(),
          referralCode: referralCode.trim() || undefined,
        },
      });
      setStoredToken(res.token);
      try {
        localStorage.removeItem("lw_pending_ref_code");
        localStorage.removeItem("lw_pending_ref_locked");
      } catch {
        // ignore
      }
      setCreatedUser(res.user);
      setCreatedCredentials(res.generatedCredentials);
      showToast("1-Click account created! Save or download your credentials.", "success");
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "1-Click registration failed.");
      void loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  const handleManualRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    if (requirePrivacy && !privacyAccepted) {
      setErrorMsg("Please tick the Privacy Policy checkbox to continue.");
      return;
    }
    if (requireRegisterCaptcha && (!captcha || !captchaAnswer.trim())) {
      setErrorMsg("Please solve the math security question before creating an account.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ token: string; user: PublicUser }>("/api/auth/register", {
        method: "POST",
        body: {
          username,
          fullName,
          email,
          phone,
          password: regPassword,
          privacyAccepted,
          captchaId: captcha?.captchaId,
          captchaAnswer: captchaAnswer.trim(),
          referralCode: referralCode.trim() || undefined,
        },
      });
      setStoredToken(res.token);
      try {
        localStorage.removeItem("lw_pending_ref_code");
        localStorage.removeItem("lw_pending_ref_locked");
      } catch {
        // ignore
      }
      showToast("Account created and signed in.", "success");
      onAuthenticated(res.user);
      onClose();
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed.");
      void loadCaptcha();
    } finally {
      setLoading(false);
    }
  };

  // Render dedicated Generated Credentials Popup after 1-Click Registration succeeds
  if (createdCredentials) {
    const bothText = `Username: ${createdCredentials.username}\nPassword: ${createdCredentials.password}`;
    return (
      <div
        className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#04071E]/95 backdrop-blur-md p-4 overflow-y-auto overscroll-contain"
        role="dialog"
        aria-modal="true"
        aria-labelledby="creds-modal-title"
      >
        <BackdropAurora />
        <div className="relative z-10 w-full max-w-md my-auto rounded-[28px] border border-cyan-400/50 bg-gradient-to-b from-[#0A103E]/95 via-[#080C34]/95 to-[#130C45]/95 shadow-[0_0_55px_rgba(99,102,241,0.35),inset_0_0_24px_rgba(56,189,248,0.12)] overflow-hidden">
          <div className="px-6 pt-6 pb-5 border-b border-indigo-400/20 bg-gradient-to-r from-[#1A1360]/70 via-[#111752]/70 to-[#0B1243]/70">
            <div className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-400/35 px-3 py-1 text-xs text-emerald-300 font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>1-Click Account Created</span>
            </div>
            <h2 id="creds-modal-title" className="mt-3 text-xl font-extrabold tracking-tight text-white">
              Save Your Username &amp; Password
            </h2>
            <p className="mt-1 text-xs text-indigo-200/80 leading-relaxed">
              Download the .txt file or copy your login details below before continuing. Your
              password is shown only once.
            </p>
          </div>

          <div className="p-6 space-y-4">
            <div className="rounded-2xl border border-indigo-400/30 bg-[#070B2D]/90 divide-y divide-indigo-400/20 overflow-hidden">
              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-indigo-300/80 uppercase tracking-wider">
                    Username
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold text-white select-all truncate">
                    {createdCredentials.username}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText("username", createdCredentials.username)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-indigo-400/35 bg-[#121853] hover:bg-[#1B226E] text-xs font-semibold text-indigo-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  {copiedField === "username" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-amber-300" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <div className="px-4 py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-indigo-300/80 uppercase tracking-wider">
                    Password
                  </p>
                  <p className="mt-0.5 font-mono text-base font-bold text-amber-300 select-all truncate">
                    {createdCredentials.password}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopyText("password", createdCredentials.password)}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl border border-indigo-400/35 bg-[#121853] hover:bg-[#1B226E] text-xs font-semibold text-indigo-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  {copiedField === "password" ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span className="text-emerald-300">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-amber-300" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={handleDownloadCredentialsTxt}
                className="min-h-[44px] px-4 py-2.5 rounded-full bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 text-xs font-extrabold text-slate-950 inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-[0_4px_18px_rgba(250,204,21,0.38)]"
              >
                <Download className="w-4 h-4" />
                {downloadedTxt ? "Downloaded (.txt)" : "Download .txt File"}
              </button>

              <button
                type="button"
                onClick={() => handleCopyText("both", bothText)}
                className="min-h-[44px] px-4 py-2.5 rounded-full border border-indigo-400/40 bg-[#121856] hover:bg-[#19206D] text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                {copiedField === "both" ? (
                  <>
                    <Check className="w-4 h-4 text-emerald-400" />
                    <span className="text-emerald-300">Copied Both</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-indigo-200" />
                    <span>Copy Both</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleFinishOneClick}
              className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-[#8B3DFF] via-[#7C3AED] to-[#6366F1] hover:brightness-110 py-2.5 text-sm font-extrabold text-white inline-flex items-center justify-center gap-2 transition-all cursor-pointer shadow-[0_4px_20px_rgba(124,58,237,0.45)]"
            >
              <span>Continue to My Account</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderMathCaptchaBlock = (label: string) => (
    <div className="rounded-2xl border border-violet-400/45 bg-gradient-to-br from-[#19115B]/95 via-[#131452]/95 to-[#0B1040]/95 p-3.5 space-y-2.5 shadow-[0_0_24px_rgba(124,58,237,0.2)]">
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-xs font-bold text-white">
          <span className="w-5 h-5 rounded-full bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
          </span>
          {label}
        </span>
        <button
          type="button"
          disabled={captchaLoading}
          onClick={() => void loadCaptcha()}
          className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-100 hover:text-amber-300 cursor-pointer disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${captchaLoading ? "animate-spin" : ""}`} />
          New Question
        </button>
      </div>

      <div className="grid grid-cols-12 gap-2.5">
        <div className="col-span-6 min-h-[44px] px-3 py-2 rounded-xl border border-indigo-400/35 bg-[#060B35]/95 text-[#FACC15] font-mono text-lg sm:text-xl font-extrabold tracking-wider tabular-nums select-none flex items-center justify-center shadow-inner">
          {captchaLoading ? "..." : captcha?.question || "Reload"}
        </div>
        <div className="col-span-6 min-h-[44px] rounded-xl border border-indigo-400/35 bg-[#060B35]/95 px-3 flex items-center gap-2 focus-within:border-cyan-400/80 focus-within:ring-2 focus-within:ring-violet-500/25 transition-all">
          <Calculator className="w-4 h-4 text-indigo-300/80 shrink-0" />
          <input
            type="text"
            inputMode="numeric"
            required
            value={captchaAnswer}
            onChange={(e) => setCaptchaAnswer(e.target.value.replace(/[^0-9-]/g, ""))}
            placeholder="Answer"
            aria-label="Math captcha answer"
            className="w-full bg-transparent text-sm font-mono font-bold text-white placeholder:font-sans placeholder:font-medium placeholder:text-indigo-300/60 focus:outline-none"
          />
        </div>
      </div>
    </div>
  );

  const renderPrivacyPolicyBlock = () => (
    <div className="rounded-xl border border-indigo-400/30 bg-[#080D36]/90 p-3.5 space-y-2">
      <label className="flex items-start gap-2.5 cursor-pointer">
        <input
          type="checkbox"
          checked={privacyAccepted}
          onChange={(e) => setPrivacyAccepted(e.target.checked)}
          className="mt-0.5 w-4 h-4 rounded border-indigo-400/50 bg-[#050826] accent-violet-500 cursor-pointer shrink-0"
        />
        <span className="text-xs leading-relaxed text-indigo-100/90">
          I agree to the{" "}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              setShowPrivacyDetails((v) => !v);
            }}
            className="font-bold text-amber-300 underline underline-offset-2 cursor-pointer hover:text-amber-200"
          >
            Privacy Policy &amp; Fair-Play Rules
          </button>{" "}
          (strictly {maxAccountsPerIp} account per IP / device).
        </span>
      </label>

      {showPrivacyDetails && (
        <div className="pt-2 border-t border-indigo-400/20 text-[11px] leading-relaxed text-indigo-200/80 space-y-1">
          <p>
            1. <strong className="text-white">Single Account Policy:</strong> Only{" "}
            {maxAccountsPerIp} player account is allowed per IP address and device. Creating
            duplicate accounts triggers automatic account suspension by Security Room.
          </p>
          <p>
            2. <strong className="text-white">Data &amp; Wallet Safety:</strong> Your account
            credentials, IP audit logs, and payout transactions are protected solely for fraud
            prevention and instant settlement.
          </p>
          <p>
            3. <strong className="text-white">Credential Responsibility:</strong> Save or download
            your 1-Click .txt credentials file securely after account creation.
          </p>
        </div>
      )}
    </div>
  );

  const renderReferralCodeBlock = () => {
    if (!referralProgramEnabled && !referralLocked) return null;
    const isLocked = referralLocked && Boolean(referralCode);
    return (
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <label className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
            <span
              className={`w-5 h-5 rounded-md flex items-center justify-center border ${
                isLocked
                  ? "bg-emerald-500/20 border-emerald-400/50"
                  : "bg-violet-500/25 border-violet-400/40"
              }`}
            >
              {isLocked ? (
                <Lock className="w-3 h-3 text-emerald-300" />
              ) : (
                <Gift className="w-3 h-3 text-amber-300" />
              )}
            </span>
            Referral Code{" "}
            <span
              className={
                isLocked ? "font-semibold text-emerald-300" : "font-normal text-indigo-300/75"
              }
            >
              {isLocked ? "(Locked from Invite)" : "(Optional)"}
            </span>
          </label>
          {referralFlags?.signupBonusForInvitee ? (
            <span className="text-[11px] font-bold text-emerald-300 font-mono">
              +{currencySymbol}
              {referralFlags.signupBonusForInvitee} extra bonus
            </span>
          ) : null}
        </div>
        <div className="relative">
          <input
            type="text"
            value={referralCode}
            readOnly={isLocked}
            aria-readonly={isLocked}
            onChange={(e) => {
              if (isLocked) return;
              setReferralCode(
                e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "").slice(0, 24)
              );
            }}
            onKeyDown={(e) => {
              if (isLocked && (e.key === "Backspace" || e.key === "Delete")) {
                e.preventDefault();
              }
            }}
            placeholder="Enter friend's referral code (e.g. LWPLAY9A2B)"
            className={`w-full min-h-[42px] rounded-xl px-3.5 py-2 text-xs font-mono font-semibold uppercase focus:outline-none ${
              isLocked
                ? "border border-emerald-400/55 bg-emerald-950/35 pr-10 text-[#FACC15] cursor-not-allowed select-none"
                : "border border-indigo-400/35 bg-[#070B30]/95 text-white placeholder:normal-case placeholder:font-sans placeholder:font-normal placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:ring-2 focus:ring-violet-500/25"
            }`}
          />
          {isLocked && (
            <span
              className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-emerald-300"
              title="Referral code is locked from your invite link"
            >
              <Lock className="w-4 h-4" />
            </span>
          )}
        </div>
        {isLocked && (
          <p className="text-[11px] text-emerald-300/90 font-medium">
            Auto-applied from your referral link and locked for signup bonus eligibility.
          </p>
        )}
        {referralStatus.message && (
          <p
            className={`text-[11px] font-medium ${
              referralStatus.state === "valid"
                ? "text-emerald-300"
                : referralStatus.state === "invalid"
                  ? "text-rose-300"
                  : "text-indigo-200"
            }`}
          >
            {referralStatus.message}
          </p>
        )}
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-[#04071E]/95 backdrop-blur-md px-3.5 py-4 sm:p-6 overflow-y-auto overscroll-contain"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-heading"
    >
      <BackdropAurora />

      <div className="relative z-10 w-full max-w-[440px] my-auto flex flex-col items-center">
        {/* Top Hero Brand Showcase */}
        <div className="relative w-full flex items-end justify-center pt-1 pb-4">
          <div className="pointer-events-none select-none -mr-1.5 sm:-mr-1 shrink-0">
            <AuthHeroGiftArt className="w-[76px] h-[64px] sm:w-28 sm:h-24 drop-shadow-[0_8px_18px_rgba(168,85,247,0.4)]" />
          </div>

          <div className="flex flex-col items-center text-center px-1 pb-1.5 sm:pb-2 min-w-0">
            <AuthCrownIcon className="w-10 h-8 sm:w-12 sm:h-10 drop-shadow-[0_4px_14px_rgba(250,204,21,0.55)]" />
            <div className="mt-1 text-xl sm:text-[28px] font-black tracking-tight leading-none whitespace-nowrap">
              <span className="text-white">{brandFirst}</span>
              {brandRest ? <span className="text-[#FACC15]"> {brandRest}</span> : null}
            </div>
            <p className="mt-1 text-[11px] sm:text-[13px] italic font-medium text-indigo-100/90 tracking-wide whitespace-nowrap">
              Play · Win · Earn
            </p>
          </div>

          <div className="pointer-events-none select-none -ml-1.5 sm:-ml-1 shrink-0">
            <AuthHeroTicketsArt className="w-[76px] h-[64px] sm:w-28 sm:h-24 drop-shadow-[0_8px_18px_rgba(99,102,241,0.45)]" />
          </div>
        </div>

        {/* Glowing Midnight-Violet Glass Auth Container */}
        <div className="relative w-full rounded-[28px] border border-cyan-400/50 bg-gradient-to-b from-[#080D36]/95 via-[#0B1044]/95 to-[#150E4C]/95 p-5 sm:p-6 shadow-[0_0_55px_rgba(56,189,248,0.22),0_0_90px_rgba(124,58,237,0.32),inset_0_0_28px_rgba(99,102,241,0.16)] overflow-hidden">
          {/* Subtle inner neon rim highlights */}
          <div
            className="pointer-events-none absolute -bottom-16 -right-16 h-44 w-44 rounded-full bg-violet-600/25 blur-3xl"
            aria-hidden="true"
          />
          <div
            className="pointer-events-none absolute -top-16 -left-16 h-40 w-40 rounded-full bg-cyan-500/15 blur-3xl"
            aria-hidden="true"
          />

          <div className="relative z-10">
            {/* Modal Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-gradient-to-br from-[#A855F7] via-[#7C3AED] to-[#4F46E5] ring-2 ring-violet-300/35 shadow-[0_0_24px_rgba(139,92,246,0.65)] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h2
                    id="auth-modal-heading"
                    className="text-lg sm:text-xl font-extrabold text-white tracking-tight truncate"
                  >
                    {mode === "login" ? "Sign In to Account" : "Create Player Account"}
                  </h2>
                  <p className="mt-0.5 text-xs italic text-indigo-200/80 truncate">
                    {mode === "login"
                      ? "Welcome back! Please login to continue."
                      : "Join and unlock instant draws & rewards."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-[#121853]/90 border border-indigo-400/35 hover:border-cyan-400/65 text-indigo-200 hover:text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                aria-label="Close authentication modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Segmented Mode Switcher */}
            <div className="mt-5 grid grid-cols-2 gap-1 p-1 rounded-full bg-[#060B32] border border-indigo-400/30 shadow-inner">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg("");
                  void loadCaptcha();
                }}
                className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-bold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === "login"
                    ? "bg-gradient-to-r from-[#8B3DFF] via-[#7C3AED] to-[#6366F1] text-white shadow-[0_4px_16px_rgba(124,58,237,0.55)]"
                    : "text-indigo-200/85 hover:text-white"
                }`}
              >
                <LogIn className="w-4 h-4" />
                <span>Sign In</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("register");
                  setErrorMsg("");
                  void loadCaptcha();
                }}
                className={`min-h-[40px] px-3 py-2 text-xs sm:text-sm font-bold rounded-full inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  mode === "register"
                    ? "bg-gradient-to-r from-[#8B3DFF] via-[#7C3AED] to-[#6366F1] text-white shadow-[0_4px_16px_rgba(124,58,237,0.55)]"
                    : "text-indigo-200/85 hover:text-white"
                }`}
              >
                <UserPlus className="w-4 h-4" />
                <span>Register</span>
              </button>
            </div>

            {errorMsg && (
              <div className="mt-4 rounded-xl border border-rose-400/45 bg-rose-500/15 px-3.5 py-2.5 text-xs font-medium text-rose-200">
                {errorMsg}
              </div>
            )}

            {mode === "login" ? (
              <form onSubmit={handleLogin} className="mt-4 space-y-4">
                <div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-white mb-1.5">
                    <span className="w-5 h-5 rounded-md bg-violet-500/25 border border-violet-400/40 flex items-center justify-center">
                      <Mail className="w-3 h-3 text-violet-300" />
                    </span>
                    Email or Username
                  </label>
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={(e) => setIdentifier(e.target.value)}
                    placeholder="lw_123456 or email"
                    className="w-full min-h-[44px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3.5 py-2.5 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:ring-2 focus:ring-violet-500/25 focus:outline-none transition-all"
                  />
                </div>

                <div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-white mb-1.5">
                    <span className="w-5 h-5 rounded-md bg-violet-500/25 border border-violet-400/40 flex items-center justify-center">
                      <Lock className="w-3 h-3 text-violet-300" />
                    </span>
                    Password
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full min-h-[44px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3.5 py-2.5 pr-11 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:ring-2 focus:ring-violet-500/25 focus:outline-none transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-indigo-300/80 hover:text-white cursor-pointer p-1"
                      aria-label="Toggle password visibility"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {requireLoginCaptcha && renderMathCaptchaBlock("Sign-In Math Captcha")}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 py-2.5 text-sm sm:text-base font-extrabold text-slate-950 inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-60 shadow-[0_6px_24px_rgba(250,204,21,0.42)]"
                >
                  <LogIn className="w-4 h-4 stroke-[2.5]" />
                  <span>{loading ? "Signing In..." : "Sign In"}</span>
                </button>
              </form>
            ) : (
              <div className="mt-4 space-y-4">
                {signupBonusEnabled && (signupBonus || 0) > 0 && (
                  <div className="text-xs text-emerald-200 bg-emerald-500/15 border border-emerald-400/35 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                    <Gift className="w-4 h-4 text-amber-300 shrink-0" />
                    <span>
                      New accounts receive a{" "}
                      <strong className="font-mono text-amber-300">
                        {currencySymbol}
                        {signupBonus}
                      </strong>{" "}
                      welcome credit automatically.
                    </span>
                  </div>
                )}

                {/* Sub-mode switcher: 1-Click Account vs Custom Sign Up */}
                {oneClickAllowed && (
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRegisterMethod("one_click");
                        setErrorMsg("");
                      }}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        registerMethod === "one_click"
                          ? "border-violet-400/70 bg-gradient-to-r from-[#7C3AED]/85 to-[#4F46E5]/85 text-white shadow-[0_4px_14px_rgba(124,58,237,0.35)]"
                          : "border-indigo-400/30 bg-[#070C36]/90 text-indigo-200 hover:text-white"
                      }`}
                    >
                      <Zap className="w-3.5 h-3.5 text-amber-300" />
                      1-Click Account
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setRegisterMethod("manual");
                        setErrorMsg("");
                      }}
                      className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                        registerMethod === "manual"
                          ? "border-violet-400/70 bg-gradient-to-r from-[#7C3AED]/85 to-[#4F46E5]/85 text-white shadow-[0_4px_14px_rgba(124,58,237,0.35)]"
                          : "border-indigo-400/30 bg-[#070C36]/90 text-indigo-200 hover:text-white"
                      }`}
                    >
                      <UserPlus className="w-3.5 h-3.5 text-cyan-300" />
                      Custom Form
                    </button>
                  </div>
                )}

                {registerMethod === "one_click" && oneClickAllowed ? (
                  <form onSubmit={handleOneClickRegister} className="space-y-4">
                    <div className="rounded-xl border border-indigo-400/30 bg-[#080D36]/90 p-3.5 flex items-start gap-2.5 text-xs text-indigo-100/90">
                      <ShieldCheck className="w-4 h-4 text-emerald-400 mt-0.5 shrink-0" />
                      <p className="leading-relaxed">
                        Generate an instant player account in 1 click. Your unique{" "}
                        <strong className="text-amber-300">Username &amp; Password</strong> will
                        appear in a popup with a{" "}
                        <strong className="text-white">.txt download</strong> option.
                      </p>
                    </div>

                    {renderReferralCodeBlock()}
                    {requireRegisterCaptcha && renderMathCaptchaBlock("Solve Math Question")}
                    {renderPrivacyPolicyBlock()}

                    <button
                      type="submit"
                      disabled={
                        loading ||
                        (requirePrivacy && !privacyAccepted) ||
                        (requireRegisterCaptcha && !captchaAnswer.trim())
                      }
                      className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 py-2.5 text-sm sm:text-base font-extrabold text-slate-950 inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-[0_6px_24px_rgba(250,204,21,0.4)]"
                    >
                      <Zap className="w-4 h-4" />
                      <span>{loading ? "Generating Account..." : "Create 1-Click Account"}</span>
                    </button>
                  </form>
                ) : (
                  <form onSubmit={handleManualRegister} className="space-y-3.5">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-white mb-1">
                          <User className="w-3.5 h-3.5 text-violet-300" />
                          Username
                        </label>
                        <input
                          type="text"
                          required
                          value={username}
                          onChange={(e) => setUsername(e.target.value)}
                          placeholder="rahim_24"
                          className="w-full min-h-[42px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3 py-2 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-white mb-1">
                          <UserPlus className="w-3.5 h-3.5 text-violet-300" />
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          value={fullName}
                          onChange={(e) => setFullName(e.target.value)}
                          placeholder="Rahim Uddin"
                          className="w-full min-h-[42px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3 py-2 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="inline-flex items-center gap-1.5 text-xs font-bold text-white mb-1">
                        <Mail className="w-3.5 h-3.5 text-violet-300" />
                        Email Address
                      </label>
                      <input
                        type="email"
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="name@example.com"
                        className="w-full min-h-[42px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3 py-2 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-white mb-1">
                          <Phone className="w-3.5 h-3.5 text-violet-300" />
                          Mobile Number
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="017XXXXXXXX"
                          className="w-full min-h-[42px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3 py-2 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="inline-flex items-center gap-1.5 text-xs font-bold text-white mb-1">
                          <Lock className="w-3.5 h-3.5 text-violet-300" />
                          Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? "text" : "password"}
                            required
                            minLength={6}
                            value={regPassword}
                            onChange={(e) => setRegPassword(e.target.value)}
                            placeholder="Min 6 chars"
                            className="w-full min-h-[42px] rounded-xl border border-indigo-400/35 bg-[#070B30]/95 px-3 py-2 pr-9 text-sm text-white placeholder:text-indigo-300/55 focus:border-cyan-400/80 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword((v) => !v)}
                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-indigo-300/80 hover:text-white cursor-pointer"
                            aria-label="Toggle password visibility"
                          >
                            {showPassword ? (
                              <EyeOff className="w-3.5 h-3.5" />
                            ) : (
                              <Eye className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    </div>

                    {renderReferralCodeBlock()}
                    {requireRegisterCaptcha && renderMathCaptchaBlock("Solve Math Question")}
                    {renderPrivacyPolicyBlock()}

                    <button
                      type="submit"
                      disabled={
                        loading ||
                        (requirePrivacy && !privacyAccepted) ||
                        (requireRegisterCaptcha && !captchaAnswer.trim())
                      }
                      className="w-full min-h-[48px] rounded-full bg-gradient-to-r from-[#FACC15] via-[#FDE047] to-[#F59E0B] hover:brightness-105 py-2.5 text-sm sm:text-base font-extrabold text-slate-950 inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50 shadow-[0_6px_24px_rgba(250,204,21,0.4)]"
                    >
                      <UserPlus className="w-4 h-4 stroke-[2.5]" />
                      <span>{loading ? "Creating Account..." : "Create Account"}</span>
                    </button>
                  </form>
                )}
              </div>
            )}

            {/* Bottom Prompt Link */}
            <div className="mt-5 text-center text-xs text-indigo-100/85">
              {mode === "login" ? (
                <>
                  Don&apos;t have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("register");
                      setErrorMsg("");
                      void loadCaptcha();
                    }}
                    className="inline-flex items-center gap-1 font-extrabold text-[#FACC15] hover:text-[#FDE047] cursor-pointer ml-1 transition-colors"
                  >
                    <span>Register Now</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              ) : (
                <>
                  Already have an account?{" "}
                  <button
                    type="button"
                    onClick={() => {
                      setMode("login");
                      setErrorMsg("");
                      void loadCaptcha();
                    }}
                    className="inline-flex items-center gap-1 font-extrabold text-[#FACC15] hover:text-[#FDE047] cursor-pointer ml-1 transition-colors"
                  >
                    <span>Sign In</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
