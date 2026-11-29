export function AuthCrownIcon({ className = "w-11 h-11" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 52"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="authCrownGold" x1="8" y1="6" x2="56" y2="48" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFF08A" />
          <stop offset="45%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="authCrownTrim" x1="12" y1="36" x2="52" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
      </defs>
      <path
        d="M8 17L19.5 29.5L32 10L44.5 29.5L56 17L51.5 40H12.5L8 17Z"
        fill="url(#authCrownGold)"
        stroke="#FEF08A"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <path d="M13 36.5H51V42.5C51 43.88 49.88 45 48.5 45H15.5C14.12 45 13 43.88 13 42.5V36.5Z" fill="url(#authCrownTrim)" />
      <circle cx="8" cy="14" r="3.4" fill="#FDE047" stroke="#FEF9C3" strokeWidth="1" />
      <circle cx="32" cy="7.5" r="4" fill="#FEF08A" stroke="#FFFBEB" strokeWidth="1.2" />
      <circle cx="56" cy="14" r="3.4" fill="#FDE047" stroke="#FEF9C3" strokeWidth="1" />
      <circle cx="32" cy="28" r="2.6" fill="#FFFBEB" fillOpacity="0.9" />
      <circle cx="22" cy="31.5" r="2" fill="#FEF08A" fillOpacity="0.85" />
      <circle cx="42" cy="31.5" r="2" fill="#FEF08A" fillOpacity="0.85" />
    </svg>
  );
}

export function AuthHeroGiftArt({ className = "w-28 h-24" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="authGiftGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#6D28D9" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="authGiftBody" x1="20" y1="36" x2="86" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="55%" stopColor="#7C3AED" />
          <stop offset="100%" stopColor="#4C1D95" />
        </linearGradient>
        <linearGradient id="authGiftLid" x1="16" y1="26" x2="90" y2="46" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#C084FC" />
          <stop offset="100%" stopColor="#6D28D9" />
        </linearGradient>
        <linearGradient id="authRibbonGold" x1="36" y1="10" x2="72" y2="96" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="50%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="authCoinGoldA" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      <circle cx="62" cy="60" r="54" fill="url(#authGiftGlow)" />

      {/* Glowing orbital swoosh */}
      <path
        d="M14 54C11 72 28 84 44 82"
        stroke="#FDE047"
        strokeWidth="3"
        strokeLinecap="round"
        strokeOpacity="0.85"
      />
      <path
        d="M16 48C14 66 28 77 42 75"
        stroke="#FB923C"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeOpacity="0.65"
      />

      {/* Gift box body */}
      <g transform="rotate(-8 54 64)">
        <rect x="24" y="42" width="58" height="48" rx="8" fill="url(#authGiftBody)" stroke="#C084FC" strokeOpacity="0.45" />
        <rect x="47" y="42" width="12" height="48" fill="url(#authRibbonGold)" />
        {/* Lid */}
        <rect x="20" y="30" width="66" height="15" rx="5" fill="url(#authGiftLid)" stroke="#E9D5FF" strokeOpacity="0.5" />
        <rect x="47" y="30" width="12" height="15" fill="url(#authRibbonGold)" />
        {/* Bow loops */}
        <path
          d="M53 30C47 16 33 14 32 23C31 29 44 31 53 30Z"
          fill="url(#authRibbonGold)"
          stroke="#FEF9C3"
          strokeWidth="1"
        />
        <path
          d="M53 30C59 16 73 14 74 23C75 29 62 31 53 30Z"
          fill="url(#authRibbonGold)"
          stroke="#FEF9C3"
          strokeWidth="1"
        />
        <circle cx="53" cy="29" r="4.5" fill="#FACC15" stroke="#FEF9C3" strokeWidth="1.2" />
      </g>

      {/* Large front coin */}
      <g transform="translate(86, 86)">
        <circle cx="0" cy="0" r="19" fill="url(#authCoinGoldA)" stroke="#FEF9C3" strokeWidth="1.8" />
        <circle cx="0" cy="0" r="14.5" fill="none" stroke="#B45309" strokeOpacity="0.4" strokeWidth="1.4" />
        <text
          x="0"
          y="6"
          textAnchor="middle"
          fill="#78350F"
          fontSize="17"
          fontWeight="900"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          ৳
        </text>
      </g>

      {/* Secondary overlapping coin */}
      <g transform="translate(115, 92)">
        <circle cx="0" cy="0" r="13.5" fill="url(#authCoinGoldA)" stroke="#FEF9C3" strokeWidth="1.5" />
        <circle cx="0" cy="0" r="10" fill="none" stroke="#B45309" strokeOpacity="0.38" strokeWidth="1.1" />
        <text
          x="0"
          y="4.5"
          textAnchor="middle"
          fill="#78350F"
          fontSize="12.5"
          fontWeight="900"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          ৳
        </text>
      </g>

      {/* Sparkles */}
      <path d="M18 22L20 27L25 29L20 31L18 36L16 31L11 29L16 27L18 22Z" fill="#FDE047" />
      <circle cx="96" cy="28" r="2.2" fill="#E9D5FF" />
      <circle cx="24" cy="96" r="2" fill="#FDE047" />
    </svg>
  );
}

export function AuthHeroTicketsArt({ className = "w-28 h-24" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 140 120"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <radialGradient id="authTicketsGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#6366F1" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#3B0764" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="authTicketBack" x1="30" y1="16" x2="110" y2="66" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#5B21B6" />
        </linearGradient>
        <linearGradient id="authTicketFront" x1="36" y1="30" x2="118" y2="86" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#7C3AED" />
          <stop offset="50%" stopColor="#5B21B6" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>
        <linearGradient id="authCoinGoldB" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
      </defs>

      <circle cx="76" cy="56" r="52" fill="url(#authTicketsGlow)" />

      {/* Back ticket */}
      <g transform="rotate(-14 70 46)">
        <rect
          x="32"
          y="22"
          width="74"
          height="42"
          rx="8"
          fill="url(#authTicketBack)"
          stroke="#DDD6FE"
          strokeOpacity="0.55"
          strokeWidth="1.2"
        />
        <text
          x="69"
          y="40"
          textAnchor="middle"
          fill="#F5F3FF"
          fontSize="10"
          fontWeight="800"
          letterSpacing="1.1"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          LOTTERY
        </text>
      </g>

      {/* Front glowing ticket */}
      <g transform="rotate(14 78 60)">
        <rect
          x="40"
          y="38"
          width="78"
          height="44"
          rx="9"
          fill="url(#authTicketFront)"
          stroke="#E9D5FF"
          strokeOpacity="0.8"
          strokeWidth="1.4"
        />
        <rect
          x="45"
          y="43"
          width="68"
          height="34"
          rx="6"
          fill="none"
          stroke="#C4B5FD"
          strokeOpacity="0.5"
          strokeDasharray="3 2.5"
        />
        <text
          x="79"
          y="58"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="10.5"
          fontWeight="900"
          letterSpacing="1.2"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          LOTTERY
        </text>
        {/* Star & side accents */}
        <path
          d="M79 62.5L80.8 66.2L84.9 66.8L81.9 69.7L82.6 73.7L79 71.8L75.4 73.7L76.1 69.7L73.1 66.8L77.2 66.2L79 62.5Z"
          fill="#FACC15"
        />
        <line x1="53" y1="68" x2="66" y2="68" stroke="#DDD6FE" strokeWidth="2" strokeLinecap="round" />
        <line x1="92" y1="68" x2="105" y2="68" stroke="#DDD6FE" strokeWidth="2" strokeLinecap="round" />
      </g>

      {/* Left floating coin */}
      <g transform="translate(26, 86)">
        <circle cx="0" cy="0" r="14.5" fill="url(#authCoinGoldB)" stroke="#FEF9C3" strokeWidth="1.5" />
        <circle cx="0" cy="0" r="10.8" fill="none" stroke="#B45309" strokeOpacity="0.38" strokeWidth="1.2" />
        <text
          x="0"
          y="5"
          textAnchor="middle"
          fill="#78350F"
          fontSize="13.5"
          fontWeight="900"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          ৳
        </text>
      </g>

      {/* Right small floating coin */}
      <g transform="translate(106, 98)">
        <ellipse cx="0" cy="0" rx="11.5" ry="9" fill="url(#authCoinGoldB)" stroke="#FEF9C3" strokeWidth="1.3" />
        <text
          x="0"
          y="3.8"
          textAnchor="middle"
          fill="#78350F"
          fontSize="10.5"
          fontWeight="900"
          fontFamily="ui-sans-serif, system-ui, sans-serif"
        >
          ৳
        </text>
      </g>

      {/* Sparkles */}
      <path d="M122 30L123.5 34L127.5 35.5L123.5 37L122 41L120.5 37L116.5 35.5L120.5 34L122 30Z" fill="#67E8F9" />
      <circle cx="24" cy="44" r="2.2" fill="#E9D5FF" />
      <circle cx="122" cy="78" r="1.8" fill="#FDE047" />
    </svg>
  );
}
