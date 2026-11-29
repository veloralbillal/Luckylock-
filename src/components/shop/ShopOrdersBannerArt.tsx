import React from "react";

export function ShopOrdersBannerArt({
  className = "w-28 h-24 sm:w-36 sm:h-28",
}: {
  className?: string;
}) {
  return (
    <div className={`relative shrink-0 select-none ${className}`}>
      <svg
        viewBox="0 0 168 136"
        fill="none"
        aria-hidden="true"
        className="w-full h-full drop-shadow-[0_12px_22px_rgba(24,20,92,0.28)]"
      >
        <defs>
          <linearGradient id="sobBagMain" x1="42" y1="38" x2="128" y2="120" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#B18CFE" />
            <stop offset="52%" stopColor="#7C4DFF" />
            <stop offset="100%" stopColor="#5B21B6" />
          </linearGradient>
          <linearGradient id="sobBagSide" x1="102" y1="42" x2="132" y2="118" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#7E4BFF" />
            <stop offset="100%" stopColor="#4318A8" />
          </linearGradient>
          <linearGradient id="sobHandle" x1="60" y1="14" x2="104" y2="54" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#E9D5FF" />
            <stop offset="50%" stopColor="#C084FC" />
            <stop offset="100%" stopColor="#7C3AED" />
          </linearGradient>
        </defs>

        {/* Soft ambient violet halo behind bag */}
        <ellipse cx="86" cy="78" rx="56" ry="42" fill="#C4B5FD" fillOpacity="0.28" />
        <ellipse cx="84" cy="118" rx="44" ry="8" fill="#1E1B4B" fillOpacity="0.24" />

        {/* Back Handle */}
        <path
          d="M72 44V30C72 20.5 79.5 14 88 14C96.5 14 103 20.5 103 30V44"
          stroke="url(#sobHandle)"
          strokeWidth="6"
          strokeLinecap="round"
        />

        {/* 3D Side Gusset */}
        <path
          d="M110 43L122 50L128 106C128.5 111 124.5 115 119.5 115H106L110 43Z"
          fill="url(#sobBagSide)"
        />

        {/* Front Bag Body */}
        <path
          d="M46 46C46 42.5 48.8 39.8 52.3 39.8H105.7C109.2 39.8 112 42.5 112 46L118 107C118.6 112.5 114.2 117.2 108.6 117.2H49.4C43.8 117.2 39.4 112.5 40 107L46 46Z"
          fill="url(#sobBagMain)"
          stroke="#DDD6FE"
          strokeOpacity="0.65"
          strokeWidth="1.5"
        />

        {/* Glossy top-left sheen */}
        <path
          d="M49 46L44.5 96C58 76 74 58 104 45H51.5C50 45 49.1 45.4 49 46Z"
          fill="#FFFFFF"
          fillOpacity="0.16"
        />

        {/* Front Handle */}
        <path
          d="M62 46V32C62 21.5 70 14 79.5 14C89 14 96.5 21.5 96.5 32V46"
          stroke="#F3E8FF"
          strokeOpacity="0.92"
          strokeWidth="5.8"
          strokeLinecap="round"
        />
        {/* Handle grommet dots */}
        <circle cx="62" cy="48" r="2.8" fill="#4C1D95" />
        <circle cx="96.5" cy="48" r="2.8" fill="#4C1D95" />

        {/* Crisp White Shopping Cart Emblem on Front Face */}
        <g transform="translate(59, 63)">
          <path
            d="M2 4H9L14.5 26H35.5L40 11H11.5"
            stroke="#FFFFFF"
            strokeWidth="3.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="17.5" cy="33" r="3" fill="#FFFFFF" />
          <circle cx="32.5" cy="33" r="3" fill="#FFFFFF" />
        </g>

        {/* Sparkling Golden 4-Point Stars & Dots */}
        <path
          d="M27 32L30 41L39 44L30 47L27 56L24 47L15 44L24 41L27 32Z"
          fill="#FDE047"
        />
        <path
          d="M141 49L143.5 56.5L151 59L143.5 61.5L141 69L138.5 61.5L131 59L138.5 56.5L141 49Z"
          fill="#FACC15"
        />
        <path
          d="M28 84L29.8 89.2L35 91L29.8 92.8L28 98L26.2 92.8L21 91L26.2 89.2L28 84Z"
          fill="#FDE047"
        />
        <path
          d="M128 88L129.6 92.4L134 94L129.6 95.6L128 100L126.4 95.6L122 94L126.4 92.4L128 88Z"
          fill="#FDE047"
        />
        <circle cx="130" cy="30" r="2.8" fill="#BAE6FD" fillOpacity="0.9" />
        <circle cx="20" cy="66" r="2.5" fill="#FDE047" fillOpacity="0.85" />
        <circle cx="148" cy="84" r="2.4" fill="#DDD6FE" fillOpacity="0.85" />
      </svg>
    </div>
  );
}
