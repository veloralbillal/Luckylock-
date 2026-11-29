import React from "react";

export function DepositHeroWalletArt({
  currencySymbol = "৳",
  className = "w-24 h-20 sm:w-28 sm:h-24",
}: {
  currencySymbol?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 156 124"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none drop-shadow-[0_10px_20px_rgba(6,16,74,0.38)] ${className}`}
    >
      <defs>
        <linearGradient id="dhCoinGold" x1="56" y1="8" x2="108" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="52%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="dhWalletBack" x1="36" y1="30" x2="128" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
        <linearGradient id="dhWalletFront" x1="32" y1="42" x2="132" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="48%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E40AF" />
        </linearGradient>
        <linearGradient id="dhClasp" x1="100" y1="60" x2="140" y2="84" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#93C5FD" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
      </defs>

      {/* Ambient glow */}
      <ellipse cx="86" cy="64" rx="58" ry="44" fill="#60A5FA" fillOpacity="0.22" />

      {/* Big Gold Coin Peeking Top */}
      <circle cx="82" cy="36" r="24" fill="url(#dhCoinGold)" stroke="#FEF9C3" strokeWidth="2.5" />
      <circle cx="82" cy="36" r="18.5" fill="#F59E0B" fillOpacity="0.35" stroke="#FEF08A" strokeWidth="1.2" />
      <text
        x="82"
        y="43"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="21"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        {currencySymbol}
      </text>

      {/* Wallet Back Rim */}
      <rect x="40" y="34" width="88" height="62" rx="14" fill="url(#dhWalletBack)" />
      {/* Wallet Inner Pocket Line */}
      <rect x="44" y="39" width="80" height="10" rx="5" fill="#93C5FD" fillOpacity="0.45" />

      {/* Wallet Front Body */}
      <rect
        x="36"
        y="44"
        width="92"
        height="58"
        rx="14"
        fill="url(#dhWalletFront)"
        stroke="#93C5FD"
        strokeOpacity="0.6"
        strokeWidth="1.5"
      />
      {/* Subtle stitching */}
      <rect
        x="41"
        y="49"
        width="82"
        height="48"
        rx="10"
        stroke="#BFDBFE"
        strokeOpacity="0.35"
        strokeWidth="1.2"
        strokeDasharray="3 3"
      />

      {/* Wallet Clasp */}
      <rect
        x="104"
        y="61"
        width="30"
        height="22"
        rx="11"
        fill="url(#dhClasp)"
        stroke="#DBEAFE"
        strokeOpacity="0.7"
        strokeWidth="1.4"
      />
      <circle cx="115" cy="72" r="5" fill="#1E3A8A" stroke="#BAE6FD" strokeWidth="1.6" />

      {/* Stacked Gold Coins Front Left */}
      <g>
        <ellipse cx="30" cy="106" rx="18" ry="6" fill="#B45309" />
        <rect x="12" y="99" width="36" height="7" fill="#D97706" />
        <ellipse cx="30" cy="99" rx="18" ry="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />

        <rect x="12" y="91" width="36" height="7" fill="#D97706" />
        <ellipse cx="30" cy="91" rx="18" ry="6" fill="#FDE047" stroke="#FEF9C3" strokeWidth="1" />

        <rect x="12" y="83" width="36" height="7" fill="#F59E0B" />
        <ellipse cx="30" cy="83" rx="18" ry="6" fill="#FEF08A" stroke="#FFFFFF" strokeWidth="1" />
      </g>
      <g>
        <ellipse cx="64" cy="109" rx="17" ry="5.5" fill="#B45309" />
        <rect x="47" y="102" width="34" height="7" fill="#D97706" />
        <ellipse cx="64" cy="102" rx="17" ry="5.5" fill="#FACC15" stroke="#FEF08A" strokeWidth="1" />

        <rect x="47" y="95" width="34" height="7" fill="#F59E0B" />
        <ellipse cx="64" cy="95" rx="17" ry="5.5" fill="#FEF08A" stroke="#FFFFFF" strokeWidth="1" />
      </g>

      {/* Sparkles */}
      <path d="M26 24L28.5 30.5L35 33L28.5 35.5L26 42L23.5 35.5L17 33L23.5 30.5L26 24Z" fill="#FDE047" />
      <circle cx="132" cy="36" r="2.2" fill="#BAE6FD" fillOpacity="0.85" />
    </svg>
  );
}

export function MobileWalletArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="32" cy="32" r="30" fill="#F3EEFF" />
      {/* Phone body tilted slightly */}
      <g transform="rotate(-7 32 30)">
        <rect x="19" y="8" width="26" height="42" rx="5" fill="#1E293B" />
        <rect x="21.5" y="12" width="21" height="33" rx="2.5" fill="#FFFFFF" />
        <rect x="29" y="9.5" width="6" height="1.4" rx="0.7" fill="#64748B" />
        {/* Pink Origami Bird Emblem */}
        <path d="M25 22L36 27L31 35L28.5 29.5L25 22Z" fill="#E11D74" />
        <path d="M29.5 18L36 27L25 22L29.5 18Z" fill="#F43F8E" />
        <path d="M36 27L39 24.5L35 31L31 35L36 27Z" fill="#BE185D" />
      </g>
      {/* Crisp Wordmark */}
      <rect x="11" y="45" width="42" height="13" rx="6.5" fill="#FFFFFF" fillOpacity="0.92" />
      <text
        x="32"
        y="55"
        textAnchor="middle"
        fill="#1E1B4B"
        fontSize="10"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        bKash
      </text>
    </svg>
  );
}

export function BankBuildingArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id="bbaBlue" x1="12" y1="10" x2="52" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="#EDF3FF" />
      {/* Pediment Roof */}
      <path d="M12 24L32 12L52 24H12Z" fill="url(#bbaBlue)" />
      <path d="M16 23L32 14L48 23H16Z" fill="#93C5FD" fillOpacity="0.35" />
      <rect x="13" y="24" width="38" height="4.5" rx="1.5" fill="#1E40AF" />
      {/* 4 Classical Columns */}
      <rect x="16" y="29.5" width="5.5" height="16.5" rx="1.2" fill="url(#bbaBlue)" />
      <rect x="25" y="29.5" width="5.5" height="16.5" rx="1.2" fill="url(#bbaBlue)" />
      <rect x="33.5" y="29.5" width="5.5" height="16.5" rx="1.2" fill="url(#bbaBlue)" />
      <rect x="42.5" y="29.5" width="5.5" height="16.5" rx="1.2" fill="url(#bbaBlue)" />
      {/* Steps Base */}
      <rect x="13" y="46.5" width="38" height="3.5" rx="1.2" fill="#2563EB" />
      <rect x="10" y="50" width="44" height="4" rx="1.5" fill="#1E3A8A" />
    </svg>
  );
}

export function CryptoCoinArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id="ccaOrange" x1="12" y1="8" x2="52" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFB020" />
          <stop offset="100%" stopColor="#EA7600" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="28" fill="url(#ccaOrange)" />
      <circle cx="32" cy="32" r="23" stroke="#FFE4B5" strokeOpacity="0.45" strokeWidth="1.5" />
      <text
        x="32"
        y="42"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="30"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        ₿
      </text>
    </svg>
  );
}

export function BanglaQrArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <rect x="2" y="2" width="60" height="60" rx="18" fill="#F5F7FF" />
      {/* Viewfinder corners */}
      <path d="M12 20V14C12 12.9 12.9 12 14 12H20" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M44 12H50C51.1 12 52 12.9 52 14V20" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M52 44V50C52 51.1 51.1 52 50 52H44" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M20 52H14C12.9 52 12 51.1 12 50V44" stroke="#0F172A" strokeWidth="3.2" strokeLinecap="round" />
      {/* QR Finder Squares */}
      <rect x="18" y="18" width="11" height="11" rx="2" stroke="#0F172A" strokeWidth="2.8" />
      <rect x="21.8" y="21.8" width="3.4" height="3.4" rx="0.6" fill="#0F172A" />
      <rect x="35" y="18" width="11" height="11" rx="2" stroke="#0F172A" strokeWidth="2.8" />
      <rect x="38.8" y="21.8" width="3.4" height="3.4" rx="0.6" fill="#0F172A" />
      <rect x="18" y="35" width="11" height="11" rx="2" stroke="#0F172A" strokeWidth="2.8" />
      <rect x="21.8" y="38.8" width="3.4" height="3.4" rx="0.6" fill="#0F172A" />
      {/* Data matrix dots */}
      <rect x="35" y="35" width="4.5" height="4.5" rx="1" fill="#0F172A" />
      <rect x="41.5" y="35" width="4.5" height="4.5" rx="1" fill="#0F172A" />
      <rect x="35" y="41.5" width="4.5" height="4.5" rx="1" fill="#0F172A" />
      <rect x="41.5" y="41.5" width="4.5" height="4.5" rx="1" fill="#2563EB" />
    </svg>
  );
}

export function AgentSupportArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="32" cy="32" r="30" fill="#EDF3FF" />
      <clipPath id="asaClip">
        <circle cx="32" cy="32" r="29" />
      </clipPath>
      <g clipPath="url(#asaClip)">
        {/* Blue Uniform Shoulders */}
        <path d="M12 62C13 48 21 43 32 43C43 43 51 48 52 62H12Z" fill="#1D4ED8" />
        <path d="M26 43L32 50L38 43H26Z" fill="#DBEAFE" />
        {/* Neck */}
        <rect x="27.5" y="36" width="9" height="8" rx="3" fill="#FDBA8C" />
        {/* Head */}
        <circle cx="32" cy="27" r="11.5" fill="#FED7AA" />
        {/* Hair */}
        <path d="M20.5 25C20.5 17.5 25.5 13 32.5 13C39.5 13 43.5 18 43.5 24.5C40.5 20.5 36.5 19 31.5 19C27 19 23.5 21 20.5 25Z" fill="#1E293B" />
        {/* Headset Band & Earcups */}
        <path d="M19.5 26C19.5 17.8 25.1 12 32 12C38.9 12 44.5 17.8 44.5 26" stroke="#1E3A8A" strokeWidth="3.2" strokeLinecap="round" />
        <rect x="17.5" y="23" width="4.5" height="9" rx="2.2" fill="#1D4ED8" />
        <rect x="42" y="23" width="4.5" height="9" rx="2.2" fill="#1D4ED8" />
        {/* Mic boom */}
        <path d="M43 30C42 35 38 36 33 36" stroke="#0F172A" strokeWidth="2" strokeLinecap="round" />
        <circle cx="32" cy="36" r="1.8" fill="#0F172A" />
        {/* Friendly Eyes & Smile */}
        <circle cx="27.5" cy="27" r="1.4" fill="#0F172A" />
        <circle cx="36.5" cy="27" r="1.4" fill="#0F172A" />
        <path d="M28.5 32C30.2 33.6 33.8 33.6 35.5 32" stroke="#9A3412" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    </svg>
  );
}

export function DepositGiftBannerArt({ className = "w-28 h-20" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 144 96"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none ${className}`}
    >
      <defs>
        <linearGradient id="dgBoxBody" x1="76" y1="34" x2="128" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333EA" />
          <stop offset="100%" stopColor="#581C87" />
        </linearGradient>
        <linearGradient id="dgBoxLid" x1="72" y1="26" x2="132" y2="44" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#6B21A8" />
        </linearGradient>
        <linearGradient id="dgRibbon" x1="94" y1="10" x2="114" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>

      {/* Soft Shadow */}
      <ellipse cx="104" cy="86" rx="30" ry="6" fill="#4C1D95" fillOpacity="0.22" />

      {/* Confetti Ribbons & Sparkles on Left */}
      <path d="M22 44C28 36 34 48 42 40" stroke="#F59E0B" strokeWidth="3.2" strokeLinecap="round" />
      <path d="M40 62C46 54 54 68 62 56" stroke="#FACC15" strokeWidth="3" strokeLinecap="round" />
      <rect x="26" y="64" width="7" height="7" rx="1.5" transform="rotate(24 26 64)" fill="#FBBF24" />
      <rect x="52" y="28" width="6" height="6" rx="1.2" transform="rotate(-18 52 28)" fill="#FDE047" />
      <circle cx="16" cy="54" r="2.5" fill="#F59E0B" />
      <circle cx="66" cy="40" r="2.2" fill="#F59E0B" />

      {/* Gift Box Body */}
      <rect x="78" y="40" width="52" height="44" rx="7" fill="url(#dgBoxBody)" />
      {/* Vertical Ribbon on Box */}
      <rect x="98" y="40" width="12" height="44" fill="url(#dgRibbon)" />

      {/* Gift Box Lid */}
      <rect x="74" y="30" width="60" height="14" rx="5" fill="url(#dgBoxLid)" stroke="#D8B4FE" strokeOpacity="0.45" strokeWidth="1" />
      <rect x="98" y="30" width="12" height="14" fill="url(#dgRibbon)" />

      {/* Golden Bow Loops */}
      <path
        d="M104 30C92 28 84 19 88 13C92 8 101 16 104 30Z"
        fill="#FACC15"
        stroke="#FEF08A"
        strokeWidth="1.5"
      />
      <path
        d="M104 30C116 28 124 19 120 13C116 8 107 16 104 30Z"
        fill="#FACC15"
        stroke="#FEF08A"
        strokeWidth="1.5"
      />
      <circle cx="104" cy="29" r="5" fill="#FDE047" stroke="#D97706" strokeWidth="1.5" />
    </svg>
  );
}
