import React from "react";

export function DailyTaskHeroArt({
  className = "w-32 h-32 sm:w-44 sm:h-44",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 220 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="dtAura" cx="52%" cy="48%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#060926" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="clipBoard" x1="62" y1="26" x2="152" y2="148" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="50%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="clipPaper" x1="76" y1="42" x2="142" y2="136" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="100%" stopColor="#E2E8F0" />
        </linearGradient>
        <linearGradient id="dtGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="dtBoxFront" x1="120" y1="98" x2="175" y2="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#4C1D95" />
        </linearGradient>
      </defs>

      {/* Ambient Backdrop Aura */}
      <circle cx="116" cy="100" r="88" fill="url(#dtAura)" />

      {/* Luminous Swoosh Ribbon */}
      <path
        d="M28 116C56 144 134 148 190 92"
        stroke="url(#dtGold)"
        strokeOpacity="0.45"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M36 96C80 144 152 138 194 74"
        stroke="#C084FC"
        strokeOpacity="0.55"
        strokeWidth="3"
        strokeLinecap="round"
      />

      {/* Sparkles */}
      <path d="M40 54L43 44L46 54L56 57L46 60L43 70L40 60L30 57Z" fill="#FACC15" />
      <path d="M188 48L190 40L192 48L200 50L192 52L190 60L188 52L180 50Z" fill="#FDE047" />
      <circle cx="52" cy="86" r="2.5" fill="#FDE047" />
      <circle cx="176" cy="36" r="2.5" fill="#60A5FA" />

      {/* 3D Clipboard */}
      <g transform="rotate(-7 110 86)">
        <rect
          x="66"
          y="30"
          width="88"
          height="112"
          rx="14"
          fill="url(#clipBoard)"
          stroke="#93C5FD"
          strokeOpacity="0.55"
          strokeWidth="1.5"
        />
        <rect x="75" y="42" width="70" height="90" rx="8" fill="url(#clipPaper)" />
        {/* Top Metal Clip */}
        <rect x="92" y="23" width="36" height="15" rx="6" fill="#CBD5E1" stroke="#64748B" strokeWidth="1" />
        <circle cx="110" cy="27" r="3" fill="#3B82F6" />

        {/* Checklist Row 1 */}
        <rect x="84" y="56" width="16" height="16" rx="4" fill="#EDE9FE" stroke="#8B5CF6" strokeWidth="1.5" />
        <path d="M88 64L91 67L97 60" stroke="#7C3AED" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="106" y="61" width="30" height="5" rx="2.5" fill="#94A3B8" />

        {/* Checklist Row 2 */}
        <rect x="84" y="80" width="16" height="16" rx="4" fill="#EDE9FE" stroke="#8B5CF6" strokeWidth="1.5" />
        <path d="M88 88L91 91L97 84" stroke="#7C3AED" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="106" y="85" width="24" height="5" rx="2.5" fill="#94A3B8" />

        {/* Checklist Row 3 */}
        <rect x="84" y="104" width="16" height="16" rx="4" fill="#E0E7FF" stroke="#A5B4FC" strokeWidth="1.5" />
        <rect x="106" y="109" width="28" height="5" rx="2.5" fill="#CBD5E1" />
      </g>

      {/* Purple Gift Box (Bottom Right) */}
      <g transform="translate(120, 96)">
        <rect x="6" y="16" width="54" height="50" rx="7" fill="url(#dtBoxFront)" stroke="#C084FC" strokeOpacity="0.4" strokeWidth="1.2" />
        <rect x="2" y="10" width="62" height="14" rx="5" fill="#A855F7" stroke="#E9D5FF" strokeOpacity="0.45" strokeWidth="1" />
        {/* Gold Vertical & Horizontal Ribbons */}
        <rect x="28" y="10" width="10" height="56" fill="url(#dtGold)" />
        <rect x="6" y="34" width="54" height="9" fill="url(#dtGold)" />
        {/* Bow */}
        <path d="M33 11C21 -1 10 1 13 10C15 15 26 14 33 11Z" fill="url(#dtGold)" />
        <path d="M33 11C45 -1 56 1 53 10C51 15 40 14 33 11Z" fill="url(#dtGold)" />
        <circle cx="33" cy="11" r="4.5" fill="#FEF08A" stroke="#D97706" strokeWidth="1.2" />
      </g>

      {/* Floating Gold ৳ Coin (Front Left) */}
      <g transform="translate(64, 114)">
        <circle cx="26" cy="26" r="24" fill="#B45309" />
        <circle cx="23" cy="23" r="23" fill="url(#dtGold)" stroke="#FEF9C3" strokeWidth="1.8" />
        <circle cx="23" cy="23" r="17" stroke="#D97706" strokeWidth="1.5" strokeOpacity="0.55" />
        <text
          x="23"
          y="31"
          textAnchor="middle"
          fill="#FFFFFF"
          fontWeight="800"
          fontSize="24"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ৳
        </text>
      </g>
    </svg>
  );
}

export function TaskGlobeBadgeIcon({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <circle cx="20" cy="20" r="15" stroke="#38BDF8" strokeWidth="2.4" fill="#0EA5E9" fillOpacity="0.16" />
      <ellipse cx="20" cy="20" rx="7.5" ry="15" stroke="#38BDF8" strokeWidth="2.2" />
      <path d="M5.5 20H34.5" stroke="#38BDF8" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M7.5 13H32.5" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
      <path d="M7.5 27H32.5" stroke="#38BDF8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function TaskProofUploadBadgeIcon({ className = "w-9 h-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 42 42" fill="none" className={className} aria-hidden="true">
      <rect x="4" y="6" width="26" height="24" rx="5" fill="#EFF6FF" stroke="#38BDF8" strokeWidth="2" />
      <circle cx="12" cy="14" r="3" fill="#FACC15" />
      <path d="M7 26L14 19L19 24L23 20L27 26H7Z" fill="#3B82F6" />
      <path
        d="M31 19L38 26H34V36H28V26H24L31 19Z"
        fill="#22C55E"
        stroke="#052E16"
        strokeOpacity="0.25"
        strokeWidth="1"
        strokeLinejoin="round"
      />
    </svg>
  );
}
