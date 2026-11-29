import React from "react";

export function LotteryHeroTrophyArt({
  className = "w-32 h-32 sm:w-44 sm:h-44",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 200 190"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 select-none drop-shadow-[0_14px_28px_rgba(250,204,21,0.32)] ${className}`}
    >
      <defs>
        <linearGradient id="lhtGoldCup" x1="60" y1="30" x2="142" y2="128" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="48%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="lhtGoldLeaf" x1="36" y1="70" x2="164" y2="156" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FDE047" />
          <stop offset="100%" stopColor="#CA8A04" />
        </linearGradient>
        <linearGradient id="lhtBase" x1="66" y1="142" x2="134" y2="170" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#3B2B5C" />
          <stop offset="100%" stopColor="#140D2E" />
        </linearGradient>
      </defs>

      {/* Ambient radial gold & magenta glow */}
      <ellipse cx="100" cy="98" rx="72" ry="62" fill="#FACC15" fillOpacity="0.16" />
      <ellipse cx="100" cy="148" rx="64" ry="20" fill="#A855F7" fillOpacity="0.28" />

      {/* Left Golden Laurel Wreath */}
      <g fill="url(#lhtGoldLeaf)">
        <path d="M52 146C40 132 34 114 34 94C34 80 39 68 46 58C44 72 44 88 49 104C54 120 64 134 76 144L52 146Z" opacity="0.35" />
        <ellipse cx="38" cy="108" rx="9" ry="4.5" transform="rotate(-38 38 108)" />
        <ellipse cx="36" cy="94" rx="9" ry="4.5" transform="rotate(-18 36 94)" />
        <ellipse cx="40" cy="79" rx="8.5" ry="4.2" transform="rotate(8 40 79)" />
        <ellipse cx="46" cy="65" rx="7.5" ry="4" transform="rotate(28 46 65)" />
        <ellipse cx="45" cy="121" rx="9.5" ry="4.6" transform="rotate(-55 45 121)" />
        <ellipse cx="56" cy="133" rx="10" ry="4.8" transform="rotate(-68 56 133)" />
        <ellipse cx="69" cy="142" rx="9.5" ry="4.5" transform="rotate(-76 69 142)" />
      </g>

      {/* Right Golden Laurel Wreath */}
      <g fill="url(#lhtGoldLeaf)">
        <ellipse cx="162" cy="108" rx="9" ry="4.5" transform="rotate(38 162 108)" />
        <ellipse cx="164" cy="94" rx="9" ry="4.5" transform="rotate(18 164 94)" />
        <ellipse cx="160" cy="79" rx="8.5" ry="4.2" transform="rotate(-8 160 79)" />
        <ellipse cx="154" cy="65" rx="7.5" ry="4" transform="rotate(-28 154 65)" />
        <ellipse cx="155" cy="121" rx="9.5" ry="4.6" transform="rotate(55 155 121)" />
        <ellipse cx="144" cy="133" rx="10" ry="4.8" transform="rotate(68 144 133)" />
        <ellipse cx="131" cy="142" rx="9.5" ry="4.5" transform="rotate(76 131 142)" />
      </g>

      {/* Trophy Handles */}
      <path
        d="M66 50H50C44 50 40 55 41 62C42 74 52 84 68 86"
        stroke="url(#lhtGoldCup)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />
      <path
        d="M134 50H150C156 50 160 55 159 62C158 74 148 84 132 86"
        stroke="url(#lhtGoldCup)"
        strokeWidth="7.5"
        strokeLinecap="round"
      />

      {/* Trophy Cup Bowl */}
      <path
        d="M62 38H138L131 86C128 104 116 116 100 116C84 116 72 104 69 86L62 38Z"
        fill="url(#lhtGoldCup)"
        stroke="#FEF9C3"
        strokeWidth="2"
      />
      {/* Top Rim Highlight */}
      <rect x="58" y="32" width="84" height="10" rx="5" fill="#FEF08A" stroke="#F59E0B" strokeWidth="1.5" />

      {/* Glossy vertical reflection */}
      <path
        d="M72 44H84L80 94C77 90 74 82 72 44Z"
        fill="#FFFFFF"
        fillOpacity="0.32"
      />

      {/* Embossed Center 5-Point Star */}
      <path
        d="M100 54L105.6 65.4L118.2 67.2L109.1 76.1L111.2 88.6L100 82.7L88.8 88.6L90.9 76.1L81.8 67.2L94.4 65.4L100 54Z"
        fill="#FEF9C3"
        stroke="#B45309"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />

      {/* Stem & Gold Collar */}
      <rect x="93" y="115" width="14" height="22" fill="url(#lhtGoldCup)" />
      <ellipse cx="100" cy="136" rx="22" ry="6" fill="#FACC15" stroke="#FEF08A" strokeWidth="1.2" />

      {/* Dark Pedestal Base with Gold Plaque */}
      <path d="M72 140H128L135 164H65L72 140Z" fill="url(#lhtBase)" stroke="#FACC15" strokeOpacity="0.45" strokeWidth="1.5" />
      <rect x="81" y="147" width="38" height="10" rx="3" fill="url(#lhtGoldCup)" />

      {/* Celebratory Confetti & Sparkles */}
      <rect x="44" y="34" width="10" height="5" rx="2" transform="rotate(-24 44 34)" fill="#F43F5E" />
      <rect x="148" y="34" width="11" height="5.5" rx="2" transform="rotate(28 148 34)" fill="#BAE6FD" />
      <rect x="30" y="54" width="8" height="4.5" rx="1.8" transform="rotate(20 30 54)" fill="#34D399" />
      <rect x="166" y="70" width="8" height="4.5" rx="1.8" transform="rotate(-32 166 70)" fill="#FACC15" />
      <path d="M54 22L56 26.5L60.5 28.5L56 30.5L54 35L52 30.5L47.5 28.5L52 26.5L54 22Z" fill="#FEF08A" />
      <circle cx="144" cy="24" r="2.2" fill="#FDE047" />
      <circle cx="32" cy="134" r="2.2" fill="#C084FC" />
      <circle cx="170" cy="128" r="2" fill="#38BDF8" />
    </svg>
  );
}

export function TrophyMetricIcon({ className = "w-11 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id="tmiGold" x1="12" y1="8" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FEF08A" />
          <stop offset="55%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
      </defs>
      <path d="M13 13H8.5C6.5 13 5.5 15 6 17.5C6.8 21.5 10 24 14.5 24.5" stroke="url(#tmiGold)" strokeWidth="3" strokeLinecap="round" />
      <path d="M35 13H39.5C41.5 13 42.5 15 42 17.5C41.2 21.5 38 24 33.5 24.5" stroke="url(#tmiGold)" strokeWidth="3" strokeLinecap="round" />
      <path d="M13 9H35L32.8 23.5C31.8 29 28.2 32.5 24 32.5C19.8 32.5 16.2 29 15.2 23.5L13 9Z" fill="url(#tmiGold)" />
      <rect x="21.5" y="32" width="5" height="6" fill="url(#tmiGold)" />
      <rect x="15.5" y="37.5" width="17" height="4.5" rx="2" fill="url(#tmiGold)" />
    </svg>
  );
}

export function TicketMetricIcon({ className = "w-11 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 48" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id="tkiBlue" x1="8" y1="10" x2="44" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#1D4ED8" />
        </linearGradient>
      </defs>
      <g transform="rotate(8 28 24)">
        <rect x="11" y="13" width="32" height="22" rx="4" fill="#1E40AF" stroke="#60A5FA" strokeWidth="1.2" />
      </g>
      <g transform="rotate(-10 24 24)">
        <rect x="7" y="12" width="34" height="23" rx="4.5" fill="url(#tkiBlue)" stroke="#BAE6FD" strokeWidth="1.5" />
        <rect x="10.5" y="15.5" width="27" height="16" rx="2.5" stroke="#E0F2FE" strokeOpacity="0.6" strokeWidth="1.2" />
        <path
          d="M24 18.5L25.6 21.8L29.2 22.3L26.6 24.8L27.2 28.4L24 26.7L20.8 28.4L21.4 24.8L18.8 22.3L22.4 21.8L24 18.5Z"
          fill="#FACC15"
        />
      </g>
    </svg>
  );
}

export function UsersMetricIcon({ className = "w-11 h-11" }: { className?: string }) {
  return (
    <svg viewBox="0 0 52 48" fill="none" aria-hidden="true" className={`shrink-0 ${className}`}>
      <defs>
        <linearGradient id="umiSide" x1="8" y1="12" x2="44" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A78BFA" />
          <stop offset="100%" stopColor="#5B21B6" />
        </linearGradient>
        <linearGradient id="umiCenter" x1="18" y1="8" x2="34" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#DDD6FE" />
          <stop offset="50%" stopColor="#8B5CF6" />
          <stop offset="100%" stopColor="#4C1D95" />
        </linearGradient>
      </defs>
      {/* Left Person */}
      <circle cx="14" cy="18" r="5" fill="url(#umiSide)" />
      <path d="M5 35C5.5 28.5 9 25.5 14 25.5C19 25.5 22.5 28.5 23 35H5Z" fill="url(#umiSide)" />
      {/* Right Person */}
      <circle cx="38" cy="18" r="5" fill="url(#umiSide)" />
      <path d="M29 35C29.5 28.5 33 25.5 38 25.5C43 25.5 46.5 28.5 47 35H29Z" fill="url(#umiSide)" />
      {/* Center Front Person */}
      <circle cx="26" cy="14.5" r="6.2" fill="url(#umiCenter)" stroke="#EDE9FE" strokeOpacity="0.65" strokeWidth="1.2" />
      <path d="M13.5 39C14.2 30.2 19 26 26 26C33 26 37.8 30.2 38.5 39H13.5Z" fill="url(#umiCenter)" stroke="#EDE9FE" strokeOpacity="0.6" strokeWidth="1.2" />
    </svg>
  );
}
