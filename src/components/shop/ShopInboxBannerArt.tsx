import React from "react";

export function ShopInboxHeaderIcon({ className = "w-7 h-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect
        x="4"
        y="8"
        width="28"
        height="20"
        rx="5"
        fill="#FFFFFF"
      />
      <path
        d="M6.5 11L16.35 18.25C17.34 18.98 18.66 18.98 19.65 18.25L29.5 11"
        stroke="#1042C8"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M21 20.5L25 23.5"
        stroke="#1042C8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function ShopInboxBannerArt({
  count = 0,
  className = "w-28 h-24 sm:w-36 sm:h-28",
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={`relative shrink-0 select-none ${className}`}>
      <svg
        viewBox="0 0 180 132"
        fill="none"
        aria-hidden="true"
        className="w-full h-full drop-shadow-[0_12px_22px_rgba(8,21,84,0.34)]"
      >
        <defs>
          <linearGradient id="sibEnvBack" x1="48" y1="42" x2="150" y2="112" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#93C5FD" />
            <stop offset="100%" stopColor="#3B82F6" />
          </linearGradient>
          <linearGradient id="sibCardBlue" x1="72" y1="22" x2="144" y2="86" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#60A5FA" />
            <stop offset="55%" stopColor="#38BDF8" />
            <stop offset="100%" stopColor="#2563EB" />
          </linearGradient>
          <linearGradient id="sibEnvFront" x1="46" y1="68" x2="156" y2="118" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#DCE8FF" />
          </linearGradient>
          <linearGradient id="sibEnvFold" x1="56" y1="60" x2="152" y2="116" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#EEF4FF" />
            <stop offset="100%" stopColor="#BFD7FF" />
          </linearGradient>
        </defs>

        {/* Soft ambient violet glow */}
        <ellipse cx="106" cy="76" rx="58" ry="42" fill="#A855F7" fillOpacity="0.28" />

        {/* Two crisp yellow burst marks on the left */}
        <rect
          x="14"
          y="40"
          width="24"
          height="7.5"
          rx="3.75"
          transform="rotate(26 14 40)"
          fill="#FACC15"
        />
        <rect
          x="12"
          y="67"
          width="22"
          height="7.5"
          rx="3.75"
          transform="rotate(-12 12 67)"
          fill="#FDE047"
        />

        {/* Tilted Opened Envelope Group */}
        <g transform="rotate(-7 104 72)">
          {/* Back inner flap */}
          <path
            d="M46 58L98 28L152 54L154 106C154 111.5 149.5 116 144 116H58C52.5 116 48 111.5 48 106L46 58Z"
            fill="url(#sibEnvBack)"
          />

          {/* Pop-out Blue Letter Card */}
          <rect
            x="64"
            y="24"
            width="76"
            height="66"
            rx="10"
            transform="rotate(4 102 57)"
            fill="url(#sibCardBlue)"
            stroke="#BAE6FD"
            strokeOpacity="0.85"
            strokeWidth="1.6"
          />
          {/* Letter lines */}
          <g transform="rotate(4 102 57)">
            <rect x="78" y="38" width="44" height="5.5" rx="2.75" fill="#FFFFFF" fillOpacity="0.95" />
            <rect x="78" y="49" width="38" height="5.5" rx="2.75" fill="#DBEAFE" fillOpacity="0.95" />
            <rect x="78" y="60" width="28" height="5.5" rx="2.75" fill="#DBEAFE" fillOpacity="0.85" />
          </g>

          {/* White Front Envelope Pocket */}
          <path
            d="M46 58L99 88L154 56V106C154 111.5 149.5 116 144 116H56C50.5 116 46 111.5 46 106V58Z"
            fill="url(#sibEnvFront)"
          />
          {/* Bottom inner triangle highlight */}
          <path
            d="M49 113L99 78L151 113C149 115 146.5 116 144 116H56C53.2 116 50.8 114.9 49 113Z"
            fill="url(#sibEnvFold)"
          />
          {/* Crisp top crease line */}
          <path
            d="M48 60L99 89L152 58"
            stroke="#93C5FD"
            strokeOpacity="0.65"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </g>

        {/* Small sparkle accents */}
        <circle cx="158" cy="108" r="2.2" fill="#E0E7FF" fillOpacity="0.8" />
        <circle cx="44" cy="30" r="2" fill="#BAE6FD" fillOpacity="0.85" />
      </svg>

      {count > 0 && (
        <span
          aria-label={`${count} messages`}
          className="absolute -top-0.5 right-0.5 sm:top-0 sm:right-1 min-w-[28px] h-7 px-1.5 rounded-full bg-[#FF1F3D] text-white text-xs sm:text-sm font-extrabold font-mono tabular-nums flex items-center justify-center shadow-[0_6px_14px_rgba(239,35,60,0.48)] ring-2 ring-white/25"
        >
          {count > 99 ? "99+" : count}
        </span>
      )}
    </div>
  );
}
