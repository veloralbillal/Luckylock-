import React from "react";

export function PopupJackpotArt({ className = "w-40 h-40 sm:w-44 sm:h-44" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 220"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <radialGradient id="epAura" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#A855F7" stopOpacity="0.65" />
          <stop offset="55%" stopColor="#4F46E5" stopOpacity="0.25" />
          <stop offset="100%" stopColor="#1E1B4B" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="epCenterSphere" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#818CF8" />
          <stop offset="45%" stopColor="#3B2FD9" />
          <stop offset="85%" stopColor="#1E1B7A" />
          <stop offset="100%" stopColor="#0F0B3D" />
        </radialGradient>
        <linearGradient id="epGold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FEF9C3" />
          <stop offset="42%" stopColor="#FACC15" />
          <stop offset="100%" stopColor="#D97706" />
        </linearGradient>
        <linearGradient id="epRibbon" x1="40" y1="140" x2="200" y2="168" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D97706" />
          <stop offset="25%" stopColor="#FDE047" />
          <stop offset="55%" stopColor="#FEF08A" />
          <stop offset="85%" stopColor="#F59E0B" />
          <stop offset="100%" stopColor="#B45309" />
        </linearGradient>
        <radialGradient id="epPinkBall" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#FB7185" />
          <stop offset="55%" stopColor="#E11D48" />
          <stop offset="100%" stopColor="#881337" />
        </radialGradient>
        <radialGradient id="epBlueBall" cx="35%" cy="30%" r="68%">
          <stop offset="0%" stopColor="#60A5FA" />
          <stop offset="55%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#1E3A8A" />
        </radialGradient>
        <linearGradient id="epGiftBox" x1="154" y1="145" x2="208" y2="202" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#F43F5E" />
          <stop offset="100%" stopColor="#9F1239" />
        </linearGradient>
      </defs>

      {/* Ambient Glow */}
      <circle cx="122" cy="112" r="98" fill="url(#epAura)" />
      <ellipse cx="120" cy="186" rx="82" ry="16" fill="#7C3AED" fillOpacity="0.28" />

      {/* Radiant Light Streaks */}
      <path d="M122 108L48 56" stroke="#C4B5FD" strokeOpacity="0.28" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M122 108L204 54" stroke="#FDE047" strokeOpacity="0.32" strokeWidth="2.5" strokeLinecap="round" />
      <path d="M122 108L212 126" stroke="#93C5FD" strokeOpacity="0.26" strokeWidth="2" strokeLinecap="round" />

      {/* Royal Gold Crown */}
      <g transform="rotate(8 130 46)">
        <path
          d="M84 68L72 30L102 48L128 16L154 48L184 30L172 68H84Z"
          fill="url(#epGold)"
          stroke="#FEF9C3"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect
          x="82"
          y="65"
          width="92"
          height="11"
          rx="5.5"
          fill="url(#epGold)"
          stroke="#FEF08A"
          strokeWidth="1.5"
        />
        <circle cx="72" cy="27" r="4.5" fill="#FEF9C3" />
        <circle cx="128" cy="14" r="5.5" fill="#FEF9C3" />
        <circle cx="184" cy="27" r="4.5" fill="#FEF9C3" />
        {/* Ruby Crown Gem */}
        <ellipse cx="128" cy="48" rx="6.5" ry="8" fill="#EF4444" stroke="#FEF08A" strokeWidth="1.6" />
        <ellipse cx="126" cy="45" rx="2" ry="2.5" fill="#FCA5A5" />
      </g>

      {/* Main Lottery Winner Sphere */}
      <circle
        cx="122"
        cy="116"
        r="54"
        fill="url(#epCenterSphere)"
        stroke="#A78BFA"
        strokeWidth="2.8"
      />
      <ellipse
        cx="102"
        cy="86"
        rx="20"
        ry="10"
        transform="rotate(-24 102 86)"
        fill="#FFFFFF"
        fillOpacity="0.24"
      />
      <text
        x="122"
        y="108"
        textAnchor="middle"
        fill="#FFFFFF"
        fontSize="13.5"
        fontWeight="800"
        letterSpacing="0.8"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
      >
        LOTTERY
      </text>
      <text
        x="122"
        y="132"
        textAnchor="middle"
        fill="#FACC15"
        fontSize="22"
        fontWeight="900"
        letterSpacing="0.5"
        fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
      >
        WINNER
      </text>

      {/* Gold Banner Ribbon with 3 Stars */}
      <path
        d="M58 140C84 156 160 156 186 140L194 159C162 178 82 178 50 159L58 140Z"
        fill="url(#epRibbon)"
        stroke="#FEF9C3"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* 3 Banner Stars */}
      <path d="M97 153L99 157.5L104 158L100 161L101 166L97 163.5L93 166L94 161L90 158L95 157.5L97 153Z" fill="#451A03" />
      <path d="M122 155L124.5 160.5L130 161L125.5 164.5L126.8 170L122 167L117.2 170L118.5 164.5L114 161L119.5 160.5L122 155Z" fill="#451A03" />
      <path d="M147 153L149 157.5L154 158L150 161L151 166L147 163.5L143 166L144 161L140 158L145 157.5L147 153Z" fill="#451A03" />

      {/* Left Pink #5 Ball */}
      <g transform="rotate(-14 50 74)">
        <circle cx="50" cy="74" r="24" fill="url(#epPinkBall)" stroke="#FDA4AF" strokeWidth="1.6" />
        <ellipse cx="42" cy="60" rx="8" ry="4" transform="rotate(-24 42 60)" fill="#FFFFFF" fillOpacity="0.3" />
        <circle cx="51" cy="75" r="12.5" fill="#FFF1F2" />
        <text
          x="51"
          y="80.5"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="16"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        >
          5
        </text>
      </g>

      {/* Right Blue #8 Ball */}
      <g transform="rotate(10 198 104)">
        <circle cx="198" cy="104" r="21" fill="url(#epBlueBall)" stroke="#93C5FD" strokeWidth="1.5" />
        <ellipse cx="191" cy="92" rx="6.5" ry="3.2" transform="rotate(-25 191 92)" fill="#FFFFFF" fillOpacity="0.32" />
        <circle cx="198" cy="105" r="11" fill="#F8FAFC" />
        <text
          x="198"
          y="110"
          textAnchor="middle"
          fill="#0F172A"
          fontSize="14.5"
          fontWeight="900"
          fontFamily="Plus Jakarta Sans, system-ui, sans-serif"
        >
          8
        </text>
      </g>

      {/* Floating Gold Coins */}
      <g transform="rotate(-20 50 132)">
        <ellipse cx="50" cy="132" rx="15" ry="10" fill="url(#epGold)" stroke="#FEF9C3" strokeWidth="1.4" />
        <ellipse cx="50" cy="132" rx="10" ry="6" stroke="#92400E" strokeOpacity="0.45" strokeWidth="1.1" />
      </g>
      <g transform="rotate(12 114 186)">
        <ellipse cx="114" cy="186" rx="14" ry="9" fill="url(#epGold)" stroke="#FEF9C3" strokeWidth="1.4" />
        <ellipse cx="114" cy="186" rx="9" ry="5.5" stroke="#92400E" strokeOpacity="0.45" strokeWidth="1.1" />
      </g>

      {/* Wrapped Red & Gold Gift Box */}
      <g transform="translate(158 144)">
        <rect x="2" y="14" width="46" height="38" rx="6" fill="url(#epGiftBox)" stroke="#FDA4AF" strokeWidth="1.2" />
        <rect x="0" y="7" width="50" height="10" rx="4" fill="#E11D48" stroke="#FECDD3" strokeWidth="1.2" />
        <rect x="21" y="7" width="8" height="45" fill="url(#epGold)" />
        <rect x="0" y="10" width="50" height="4" fill="url(#epGold)" />
        <path d="M25 8C17 0 10 2 14 8H25Z" fill="url(#epGold)" stroke="#FEF9C3" strokeWidth="1" />
        <path d="M25 8C33 0 40 2 36 8H25Z" fill="url(#epGold)" stroke="#FEF9C3" strokeWidth="1" />
      </g>

      {/* Gold Sparkles */}
      <path d="M206 60L208 66L214 68L208 70L206 76L204 70L198 68L204 66L206 60Z" fill="#FEF08A" />
      <path d="M36 164L37.5 168L41.5 169.5L37.5 171L36 175L34.5 171L30.5 169.5L34.5 168L36 164Z" fill="#FEF08A" />
      <circle cx="80" cy="40" r="2.5" fill="#FDE047" />
      <circle cx="192" cy="144" r="2.3" fill="#C4B5FD" />
    </svg>
  );
}
