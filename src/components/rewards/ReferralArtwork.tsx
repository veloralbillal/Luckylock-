import React from "react";

export function ReferralHeroGiftArt({ className = "w-32 h-32 sm:w-44 sm:h-44" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 220 200"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="refGiftAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#3B82F6" stopOpacity="0.3" />
          <stop offset="100%" stopColor="#060926" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="boxFront" x1="65" y1="75" x2="145" y2="165" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333EA" />
          <stop offset="55%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#3B0764" />
        </linearGradient>
        <linearGradient id="boxSide" x1="138" y1="80" x2="180" y2="155" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7E22CE" />
          <stop offset="100%" stopColor="#2E1065" />
        </linearGradient>
        <linearGradient id="boxLid" x1="60" y1="54" x2="178" y2="95" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="50%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#4C1D95" />
        </linearGradient>
        <linearGradient id="goldRibbon" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="coinFace" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FBBF24" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>

      {/* Ambient Glow */}
      <circle cx="118" cy="100" r="88" fill="url(#refGiftAura)" />

      {/* Confetti & Sparkles */}
      <path d="M35 45L45 38L49 49L38 54Z" fill="#A855F7" opacity="0.85" />
      <path d="M188 46L198 52L190 61L183 54Z" fill="#FACC15" opacity="0.9" />
      <path d="M34 114L44 108L48 118L36 123Z" fill="#38BDF8" opacity="0.85" />
      <path d="M188 124L196 118L200 128L190 133Z" fill="#FDE047" opacity="0.85" />
      <circle cx="72" cy="34" r="3" fill="#FDE047" />
      <circle cx="176" cy="36" r="2.5" fill="#60A5FA" />
      <circle cx="198" cy="96" r="2.5" fill="#F472B6" />
      <circle cx="52" cy="164" r="2.5" fill="#38BDF8" />

      {/* Gift Box Main Body */}
      <path
        d="M72 86L134 102V162L72 142V86Z"
        fill="url(#boxFront)"
        stroke="#C084FC"
        strokeOpacity="0.35"
        strokeWidth="1.2"
      />
      <path
        d="M134 102L178 86V142L134 162V102Z"
        fill="url(#boxSide)"
        stroke="#A855F7"
        strokeOpacity="0.3"
        strokeWidth="1.2"
      />

      {/* Vertical Gold Ribbon on Box Front & Side */}
      <path d="M97 92L111 96V155L97 150V92Z" fill="url(#goldRibbon)" />
      <path d="M150 96L163 91V149L150 155V96Z" fill="url(#goldRibbon)" opacity="0.92" />

      {/* Box Lid */}
      <path
        d="M64 74L126 56L186 73L134 94L64 74Z"
        fill="url(#boxLid)"
        stroke="#E9D5FF"
        strokeOpacity="0.45"
        strokeWidth="1.2"
      />
      <path d="M64 74L134 94V106L64 86V74Z" fill="#6D28D9" />
      <path d="M134 94L186 73V85L134 106V94Z" fill="#4C1D95" />

      {/* Ribbon across Lid */}
      <path d="M95 65L156 83L167 79L106 61Z" fill="url(#goldRibbon)" />
      <path d="M94 83L153 63L164 67L105 87Z" fill="url(#goldRibbon)" />

      {/* Ribbon Bow */}
      <path
        d="M126 67C105 46 86 47 89 62C92 73 114 73 126 67Z"
        fill="url(#goldRibbon)"
        stroke="#FEF9C3"
        strokeWidth="1"
      />
      <path
        d="M126 67C147 44 167 45 163 61C160 72 138 73 126 67Z"
        fill="url(#goldRibbon)"
        stroke="#FEF9C3"
        strokeWidth="1"
      />
      <ellipse cx="126" cy="67" rx="9" ry="7" fill="#FDE047" stroke="#D97706" strokeWidth="1.5" />

      {/* Floating Coin 1 (Top Left) */}
      <g transform="translate(26, 56)">
        <circle cx="20" cy="20" r="19" fill="#B45309" />
        <circle cx="18" cy="18" r="18" fill="url(#coinFace)" stroke="#FEF9C3" strokeWidth="1.5" />
        <circle cx="18" cy="18" r="13" stroke="#D97706" strokeWidth="1.2" strokeOpacity="0.55" />
        <text
          x="18"
          y="24"
          textAnchor="middle"
          fill="#78350F"
          fontWeight="800"
          fontSize="17"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ৳
        </text>
      </g>

      {/* Floating Coin 2 (Bottom Front Left) */}
      <g transform="translate(34, 114)">
        <circle cx="24" cy="24" r="23" fill="#B45309" />
        <circle cx="21" cy="21" r="22" fill="url(#coinFace)" stroke="#FEF9C3" strokeWidth="1.6" />
        <circle cx="21" cy="21" r="16" stroke="#D97706" strokeWidth="1.4" strokeOpacity="0.55" />
        <text
          x="21"
          y="28"
          textAnchor="middle"
          fill="#78350F"
          fontWeight="800"
          fontSize="21"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ৳
        </text>
      </g>

      {/* Floating Coin 3 (Bottom Right) */}
      <g transform="translate(158, 126)">
        <circle cx="19" cy="19" r="18" fill="#B45309" />
        <circle cx="17" cy="17" r="17" fill="url(#coinFace)" stroke="#FEF9C3" strokeWidth="1.4" />
        <circle cx="17" cy="17" r="12" stroke="#D97706" strokeWidth="1.2" strokeOpacity="0.55" />
        <text
          x="17"
          y="22.5"
          textAnchor="middle"
          fill="#78350F"
          fontWeight="800"
          fontSize="16"
          fontFamily="Plus Jakarta Sans, sans-serif"
        >
          ৳
        </text>
      </g>
    </svg>
  );
}

export function HandshakeGoldIcon({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="handGold" x1="4" y1="10" x2="36" y2="30" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path
        d="M5 18L11.5 11.5C13 10 15.2 9.8 17 11L20 13L23.5 10.5C25.3 9.3 27.6 9.6 29.1 11.1L35 17L30.5 22L28.5 20.5L23.5 25.5C21.8 27.2 19 27.2 17.3 25.5L15 23.2L10.5 25.5L5 18Z"
        fill="url(#handGold)"
        stroke="#78350F"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <path d="M14.5 23L18 26.5M18 20.5L21.5 24M21.5 18L25 21.5" stroke="#78350F" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function WhatsAppGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M12 2.5C6.75 2.5 2.5 6.75 2.5 12C2.5 13.78 2.99 15.44 3.85 16.86L2.5 21.5L7.28 20.19C8.65 20.98 10.27 21.5 12 21.5C17.25 21.5 21.5 17.25 21.5 12C21.5 6.75 17.25 2.5 12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      <path
        d="M9.4 8.7C9.15 8.2 8.9 8.2 8.65 8.2C8.45 8.2 8.15 8.25 7.9 8.55C7.65 8.85 7 9.45 7 10.7C7 11.95 7.9 13.15 8.05 13.35C8.2 13.55 9.85 16.15 12.45 17.15C14.6 18 15.05 17.85 15.5 17.8C15.95 17.75 16.95 17.2 17.15 16.65C17.35 16.1 17.35 15.65 17.3 15.55C17.25 15.45 17.05 15.35 16.75 15.2C16.45 15.05 15.05 14.35 14.8 14.25C14.55 14.15 14.35 14.1 14.15 14.4C13.95 14.7 13.4 15.35 13.25 15.55C13.1 15.75 12.9 15.75 12.6 15.6C12.3 15.45 11.35 15.15 10.2 14.1C9.3 13.3 8.7 12.35 8.55 12.05C8.4 11.75 8.55 11.6 8.7 11.45C8.85 11.3 9 11.1 9.15 10.9C9.3 10.7 9.35 10.55 9.45 10.35C9.55 10.15 9.5 10 9.4 9.8C9.3 9.6 8.85 8.45 9.4 8.7Z"
        fill="currentColor"
      />
    </svg>
  );
}

export function TelegramGlyph({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path
        d="M20.8 4.6L3.4 11.3C2.2 11.8 2.2 12.5 3.2 12.8L7.7 14.2L18 7.7C18.5 7.4 18.9 7.6 18.6 7.9L10.3 15.4L10 19.8C10.5 19.8 10.7 19.6 11 19.3L13.2 17.2L17.7 20.5C18.5 21 19.1 20.7 19.3 19.7L21.9 5.9C22.2 4.7 21.5 4.3 20.8 4.6Z"
        fill="currentColor"
      />
    </svg>
  );
}
