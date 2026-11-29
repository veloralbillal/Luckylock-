import React from "react";

export function WithdrawHeroWalletArt({
  currencySymbol = "৳",
  className = "w-32 h-28 sm:w-40 sm:h-32",
}: {
  currencySymbol?: string;
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 184 146"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none drop-shadow-[0_14px_26px_rgba(7,12,56,0.45)] ${className}`}
    >
      <defs>
        <linearGradient id="whWalletBody" x1="48" y1="42" x2="148" y2="118" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#9333EA" />
          <stop offset="50%" stopColor="#6D28D9" />
          <stop offset="100%" stopColor="#2563EB" />
        </linearGradient>
        <linearGradient id="whWalletFlap" x1="106" y1="62" x2="152" y2="94" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>
        <linearGradient id="whCoin" x1="78" y1="10" x2="128" y2="62" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="whOrbit" x1="20" y1="90" x2="150" y2="132" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="65%" stopColor="#F59E0B" stopOpacity="0.85" />
          <stop offset="100%" stopColor="#60A5FA" stopOpacity="0.2" />
        </linearGradient>
      </defs>

      {/* Ambient violet-cyan glow */}
      <ellipse cx="102" cy="76" rx="68" ry="48" fill="#818CF8" fillOpacity="0.28" />

      {/* Golden Orbit Swoosh */}
      <path
        d="M36 66C14 88 26 116 68 122C112 128 158 106 168 78"
        stroke="url(#whOrbit)"
        strokeWidth="4.5"
        strokeLinecap="round"
      />

      {/* Tilted Wallet & Top Coin */}
      <g transform="rotate(-10 100 76)">
        {/* Top Peeking Gold Coin */}
        <circle cx="102" cy="36" r="24" fill="url(#whCoin)" stroke="#FEF9C3" strokeWidth="2.4" />
        <circle cx="102" cy="36" r="18.5" fill="#F59E0B" fillOpacity="0.32" stroke="#FEF08A" strokeWidth="1.2" />
        <text
          x="102"
          y="43"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="21"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {currencySymbol}
        </text>

        {/* Back Wallet Flap */}
        <rect x="46" y="38" width="98" height="68" rx="16" fill="#4C1D95" />

        {/* Main Purple-Blue Leather Wallet */}
        <rect
          x="44"
          y="46"
          width="102"
          height="66"
          rx="16"
          fill="url(#whWalletBody)"
          stroke="#C4B5FD"
          strokeOpacity="0.65"
          strokeWidth="1.6"
        />

        {/* Subtle Inner Stitching */}
        <rect
          x="50"
          y="52"
          width="90"
          height="54"
          rx="12"
          stroke="#DDD6FE"
          strokeOpacity="0.3"
          strokeWidth="1.2"
          strokeDasharray="3 3"
        />

        {/* Button Clasp */}
        <rect
          x="116"
          y="67"
          width="34"
          height="24"
          rx="12"
          fill="url(#whWalletFlap)"
          stroke="#BAE6FD"
          strokeOpacity="0.7"
          strokeWidth="1.4"
        />
        <circle cx="129" cy="79" r="5.5" fill="#E0E7FF" stroke="#312E81" strokeWidth="2" />
      </g>

      {/* Bottom Left Coin */}
      <g transform="rotate(-16 62 118)">
        <circle cx="62" cy="118" r="16" fill="url(#whCoin)" stroke="#FEF9C3" strokeWidth="1.8" />
        <text
          x="62"
          y="123"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="14"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {currencySymbol}
        </text>
      </g>

      {/* Floating Small Right Coin */}
      <g transform="rotate(14 158 66)">
        <circle cx="158" cy="66" r="12" fill="url(#whCoin)" stroke="#FEF9C3" strokeWidth="1.5" />
        <text
          x="158"
          y="70"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.5"
          fontWeight="800"
          fontFamily="system-ui, -apple-system, sans-serif"
        >
          {currencySymbol}
        </text>
      </g>

      {/* Sparkles */}
      <circle cx="38" cy="54" r="2.2" fill="#FDE047" />
      <circle cx="154" cy="36" r="2.5" fill="#BAE6FD" />
    </svg>
  );
}

export function InternationalGlobeArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="32" cy="32" r="29" fill="#E6F2FF" />
      <circle cx="32" cy="32" r="22" fill="#D5EAFF" />
      <circle cx="32" cy="32" r="15" stroke="#1040B8" strokeWidth="2.4" />
      <ellipse cx="32" cy="32" rx="7.2" ry="15" stroke="#1040B8" strokeWidth="2.2" />
      <path d="M17.5 32H46.5" stroke="#1040B8" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M19.5 24.5H44.5" stroke="#1040B8" strokeWidth="2" strokeLinecap="round" />
      <path d="M19.5 39.5H44.5" stroke="#1040B8" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function AgentBankArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="32" cy="32" r="29" fill="#DCFCE7" />
      <circle cx="32" cy="32" r="22" fill="#C4F7DD" />
      <path d="M18 26L32 17L46 26H18Z" fill="#0F4C5C" />
      <rect x="19" y="27" width="26" height="2.8" rx="1" fill="#0F4C5C" />
      <rect x="21.5" y="30.5" width="3.5" height="11" rx="1" fill="#0F4C5C" />
      <rect x="30.25" y="30.5" width="3.5" height="11" rx="1" fill="#0F4C5C" />
      <rect x="39" y="30.5" width="3.5" height="11" rx="1" fill="#0F4C5C" />
      <rect x="18" y="42.5" width="28" height="3.5" rx="1.2" fill="#0F4C5C" />
    </svg>
  );
}

export function BankCryptoArt({ className = "w-14 h-14" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="32" cy="32" r="29" fill="#FFF3DE" />
      <circle cx="32" cy="32" r="22" fill="#FCE8C3" />
      {/* Bank Building */}
      <path d="M16 25L30 16L44 25H16Z" fill="#0B2D71" />
      <rect x="17" y="26" width="26" height="2.8" rx="1" fill="#0B2D71" />
      <rect x="19.5" y="29.5" width="3.5" height="10.5" rx="1" fill="#0B2D71" />
      <rect x="28.25" y="29.5" width="3.5" height="10.5" rx="1" fill="#0B2D71" />
      <rect x="37" y="29.5" width="3.5" height="10.5" rx="1" fill="#0B2D71" />
      <rect x="16" y="41" width="28" height="3.5" rx="1.2" fill="#0B2D71" />
      {/* Orange Bitcoin Coin Badge */}
      <circle cx="44" cy="40" r="11" fill="#F7931A" stroke="#FFFFFF" strokeWidth="2" />
      <text
        x="44"
        y="44"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="12.5"
        fontWeight="800"
        fontFamily="system-ui, -apple-system, sans-serif"
      >
        ₿
      </text>
    </svg>
  );
}

export function PayoutMegaphoneArt({ className = "w-16 h-14" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 88 76"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none drop-shadow-[0_8px_16px_rgba(6,12,56,0.38)] ${className}`}
    >
      <defs>
        <linearGradient id="pmCone" x1="22" y1="24" x2="66" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="55%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#4F46E5" />
        </linearGradient>
        <linearGradient id="pmRim" x1="52" y1="12" x2="72" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F5D0FE" />
          <stop offset="100%" stopColor="#A855F7" />
        </linearGradient>
      </defs>

      <g transform="rotate(-14 44 38)">
        {/* Handle */}
        <rect x="26" y="44" width="9" height="18" rx="4.5" transform="rotate(14 26 44)" fill="#6D28D9" stroke="#C4B5FD" strokeWidth="1.2" />
        {/* Back tail */}
        <rect x="12" y="31" width="12" height="14" rx="4" fill="#3B82F6" />
        {/* Megaphone Body */}
        <path
          d="M22 30L60 14V56L22 44V30Z"
          fill="url(#pmCone)"
          stroke="#DDD6FE"
          strokeOpacity="0.65"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
        {/* Mouth Rim */}
        <ellipse cx="62" cy="35" rx="8" ry="21" fill="url(#pmRim)" />
        <ellipse cx="61" cy="35" rx="5" ry="15.5" fill="#312E81" />
        {/* Golden Speaker Core */}
        <ellipse cx="61" cy="35" rx="3" ry="6.5" fill="#FACC15" />
      </g>
    </svg>
  );
}
