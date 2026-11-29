import { ArrowRight, Calendar, Megaphone, Star, Trophy, X, Zap } from "lucide-react";
import React, { useEffect, useState } from "react";
import type { PopupEventConfig, PopupEventTheme } from "../types/lottery";
import { PopupJackpotArt } from "./PopupJackpotArt";

interface EventPopupModalProps {
  open: boolean;
  config: PopupEventConfig | null | undefined;
  siteName?: string;
  onCancel: () => void;
  onAction: (target: string) => void;
}

const THEME_STYLES: Record<
  PopupEventTheme,
  {
    shellBg: string;
    shellBorder: string;
    topGlow: string;
    tagBadge: string;
    kickerText: string;
    titleAccent: string;
    swooshColor: string;
    zapColor: string;
    calloutBg: string;
    ctaClass: string;
    cancelClass: string;
  }
> = {
  navy_gold: {
    shellBg: "bg-gradient-to-b from-[#171147] via-[#120B38] to-[#0B0726]",
    shellBorder: "border-violet-400/40 shadow-[0_24px_80px_rgba(76,29,149,0.62)]",
    topGlow: "from-violet-500/25 via-indigo-500/15 to-transparent",
    tagBadge: "bg-[#22165C]/90 border-violet-400/40 text-amber-300",
    kickerText: "text-amber-300",
    titleAccent: "text-[#FACC15]",
    swooshColor: "#FACC15",
    zapColor: "text-violet-400",
    calloutBg: "bg-[#0B0827]/85 border-indigo-400/25",
    ctaClass:
      "bg-gradient-to-b from-[#FFE259] via-[#FACC15] to-[#EAB308] hover:from-[#FEF08A] hover:to-[#FACC15] text-[#09081E] shadow-[0_10px_28px_rgba(250,204,21,0.34),inset_0_1px_1px_rgba(255,255,255,0.75)]",
    cancelClass:
      "border-indigo-300/40 bg-white/[0.06] hover:bg-white/[0.12] text-white",
  },
  emerald: {
    shellBg: "bg-gradient-to-b from-[#0A2E25] via-[#07221B] to-[#041511]",
    shellBorder: "border-emerald-400/40 shadow-[0_24px_80px_rgba(6,95,70,0.58)]",
    topGlow: "from-emerald-500/25 via-teal-500/15 to-transparent",
    tagBadge: "bg-emerald-950/90 border-emerald-400/40 text-amber-300",
    kickerText: "text-emerald-300",
    titleAccent: "text-emerald-300",
    swooshColor: "#34D399",
    zapColor: "text-emerald-400",
    calloutBg: "bg-[#041A14]/85 border-emerald-400/25",
    ctaClass:
      "bg-gradient-to-b from-[#34D399] via-[#10B981] to-[#059669] hover:from-[#6EE7B7] hover:to-[#10B981] text-[#031A12] shadow-[0_10px_28px_rgba(16,185,129,0.34),inset_0_1px_1px_rgba(255,255,255,0.55)]",
    cancelClass:
      "border-emerald-300/35 bg-white/[0.06] hover:bg-white/[0.12] text-white",
  },
  crimson: {
    shellBg: "bg-gradient-to-b from-[#330D24] via-[#22081B] to-[#130411]",
    shellBorder: "border-rose-400/40 shadow-[0_24px_80px_rgba(159,18,57,0.58)]",
    topGlow: "from-rose-500/25 via-fuchsia-500/15 to-transparent",
    tagBadge: "bg-rose-950/90 border-rose-400/40 text-amber-300",
    kickerText: "text-rose-300",
    titleAccent: "text-amber-300",
    swooshColor: "#FBBF24",
    zapColor: "text-rose-400",
    calloutBg: "bg-[#190514]/85 border-rose-400/25",
    ctaClass:
      "bg-gradient-to-b from-[#FFE259] via-[#FACC15] to-[#EAB308] hover:from-[#FEF08A] hover:to-[#FACC15] text-[#1A0513] shadow-[0_10px_28px_rgba(250,204,21,0.34),inset_0_1px_1px_rgba(255,255,255,0.75)]",
    cancelClass:
      "border-rose-300/35 bg-white/[0.06] hover:bg-white/[0.12] text-white",
  },
};

function splitPopupTitle(rawTitle: string): { lead: string; accent: string } {
  const words = (rawTitle || "Mega Bonus Week Is Live").trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    return { lead: words[0] || "Mega Bonus", accent: "" };
  }
  const splitAt = words.length >= 4 ? 2 : Math.ceil(words.length / 2);
  return {
    lead: words.slice(0, splitAt).join(" "),
    accent: words.slice(splitAt).join(" "),
  };
}

function renderFormattedMessage(message: string) {
  const highlightRegex = /(SHA-256|instant wallet prize|bonus Lucky Wheel|Lucky Wheel|instant)/gi;
  const parts = message.split(highlightRegex);
  return parts.map((part, idx) => {
    if (
      part &&
      /^(?:SHA-256|instant wallet prize|bonus Lucky Wheel|Lucky Wheel|instant)$/i.test(part)
    ) {
      return (
        <span key={idx} className="font-bold text-amber-300">
          {part}
        </span>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export function EventPopupModal({
  open,
  config,
  siteName,
  onCancel,
  onAction,
}: EventPopupModalProps) {
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [config?.imageUrl]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onCancel]);

  if (!open || !config) return null;

  const theme = THEME_STYLES[config.theme || "navy_gold"] || THEME_STYLES.navy_gold;
  const hasImage = Boolean(config.imageUrl && config.imageUrl.trim() && !imageFailed);
  const cancelText = config.cancelLabel?.trim() || "Cancel";
  const ctaText = config.ctaLabel?.trim() || "Explore Active Draws";
  const allowCancel = config.allowCancel !== false;
  const { lead: titleLead, accent: titleAccent } = splitPopupTitle(config.title);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="event-popup-title"
      className="fixed inset-0 z-[110] flex items-center justify-center p-3.5 sm:p-6 bg-[#040314]/80 backdrop-blur-sm overflow-y-auto"
      onClick={onCancel}
    >
      <div
        className={`relative w-full max-w-[500px] my-auto rounded-[28px] border ${theme.shellBorder} ${theme.shellBg} text-white overflow-hidden transition-transform duration-150`}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Subtle Radial Ambient Glows */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-20 inset-x-0 h-56 bg-gradient-to-b ${theme.topGlow}`}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 left-1/2 -translate-x-1/2 w-[125%] h-36 rounded-full bg-violet-600/20 blur-2xl"
        />

        {/* Top Header Row: Event Tag + Brand + Close Button */}
        <div className="relative z-10 flex items-center justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6">
          <div className="flex flex-wrap items-center gap-2.5 min-w-0 pr-2">
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full border text-xs font-bold whitespace-nowrap ${theme.tagBadge}`}
            >
              <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0" />
              <span>{config.eventTag?.trim() || "Special Jackpot Event"}</span>
            </span>

            {siteName && (
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200 border-l border-white/20 pl-2.5 whitespace-nowrap truncate">
                <Trophy className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">{siteName}</span>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Close event popup"
            className="w-10 h-10 shrink-0 rounded-full border border-white/25 bg-black/35 hover:bg-black/55 text-white flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Hero Split Band: Display Headline + Crowned Jackpot Illustration */}
        <div className="relative z-10 px-5 pt-4 pb-2 sm:px-6">
          <div className="grid grid-cols-[1.15fr_0.85fr] items-center gap-2">
            {/* Left Copy */}
            <div className="min-w-0">
              <h2
                id="event-popup-title"
                className="font-display italic font-extrabold tracking-tight leading-[1.06] text-[24px] sm:text-[31px] [text-wrap:balance]"
              >
                <span className="block text-white drop-shadow-sm">{titleLead}</span>
                {titleAccent && (
                  <span className={`block ${theme.titleAccent} drop-shadow-sm`}>
                    {titleAccent}
                  </span>
                )}
              </h2>

              {/* Golden Curved Underline Swoosh */}
              <svg
                viewBox="0 0 180 14"
                fill="none"
                aria-hidden="true"
                className="w-40 sm:w-48 h-3 mt-1.5"
              >
                <path
                  d="M2 10C48 3 116 2 178 6"
                  stroke={theme.swooshColor}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                />
              </svg>

              {config.subtitle?.trim() && (
                <div className="mt-3 flex items-start gap-2 text-xs sm:text-[13px] font-medium text-slate-200 leading-snug">
                  <Zap className={`w-4 h-4 shrink-0 mt-0.5 fill-current ${theme.zapColor}`} />
                  <span>{config.subtitle}</span>
                </div>
              )}
            </div>

            {/* Right Visual Slot (Uploaded Banner Image OR Custom Crowned Jackpot Art) */}
            <div className="flex items-center justify-center">
              {hasImage ? (
                <div className="relative w-full aspect-square max-w-[168px] rounded-2xl border border-white/20 overflow-hidden bg-slate-900 shadow-lg">
                  <img
                    src={config.imageUrl}
                    alt={config.title}
                    referrerPolicy="no-referrer"
                    onError={() => setImageFailed(true)}
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                </div>
              ) : (
                <PopupJackpotArt className="w-36 h-36 sm:w-44 sm:h-44 -mr-2 drop-shadow-[0_12px_26px_rgba(15,23,42,0.55)]" />
              )}
            </div>
          </div>
        </div>

        {/* Body Message Card & Stacked Thumb Actions */}
        <div className="relative z-10 px-5 pb-5 pt-2 sm:px-6 sm:pb-6 space-y-4">
          {config.message?.trim() && (
            <div
              className={`rounded-2xl border px-4 py-3.5 sm:px-5 sm:py-4 flex items-center gap-3.5 ${theme.calloutBg}`}
            >
              <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center shrink-0">
                <Megaphone className="w-6 h-6 text-rose-400 -rotate-12" />
              </div>
              <div className="border-l border-white/15 pl-3.5 text-xs sm:text-sm leading-relaxed text-slate-200 whitespace-pre-line">
                {renderFormattedMessage(config.message)}
              </div>
            </div>
          )}

          {(config.startsAt || config.endsAt) && (
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300 font-mono tabular-nums px-1">
              <Calendar className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              {config.startsAt && <span>Starts: {new Date(config.startsAt).toLocaleString()}</span>}
              {config.startsAt && config.endsAt && <span aria-hidden="true">·</span>}
              {config.endsAt && <span>Ends: {new Date(config.endsAt).toLocaleString()}</span>}
            </div>
          )}

          {/* Stacked Full-Width CTA & Secondary Cancel */}
          <div className="space-y-2.5 pt-1">
            {ctaText && (
              <button
                type="button"
                onClick={() => onAction(config.ctaTarget || "#campaigns")}
                className={`w-full min-h-[50px] px-5 py-3 rounded-2xl text-sm sm:text-base font-extrabold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${theme.ctaClass}`}
              >
                <span>{ctaText}</span>
                <ArrowRight className="w-4 h-4 stroke-[2.5]" />
              </button>
            )}

            {allowCancel && (
              <button
                type="button"
                onClick={onCancel}
                className={`w-full min-h-[46px] px-5 py-2.5 rounded-2xl border text-sm sm:text-base font-bold transition-all active:scale-[0.98] cursor-pointer whitespace-nowrap ${theme.cancelClass}`}
              >
                {cancelText}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
