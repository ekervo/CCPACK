/** Canton Pack logo mark: a sealed gold foil pack with a lime security strip. No text. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 36 44" role="img" aria-label="Canton Pack" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bm-foil" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#F7EAB0" />
          <stop offset="0.35" stopColor="#D9AE45" />
          <stop offset="0.7" stopColor="#8F6B1E" />
          <stop offset="1" stopColor="#F1D985" />
        </linearGradient>
        <linearGradient id="bm-shine" x1="0" y1="0" x2="1" y2="0.4">
          <stop offset="0.2" stopColor="#fff" stopOpacity="0" />
          <stop offset="0.42" stopColor="#fff" stopOpacity="0.5" />
          <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
        <pattern id="bm-rib" width="2" height="4" patternUnits="userSpaceOnUse">
          <rect width="1" height="4" fill="#fff" fillOpacity="0.38" />
          <rect x="1" width="1" height="4" fill="#5b4210" fillOpacity="0.35" />
        </pattern>
        <clipPath id="bm-body">
          <rect x="4" y="2" width="28" height="40" rx="3.5" />
        </clipPath>
      </defs>

      <rect x="4" y="2" width="28" height="40" rx="3.5" fill="url(#bm-foil)" />
      <g clipPath="url(#bm-body)">
        {/* fine wave lines across the pouch */}
        {[0, 1, 2, 3].map((i) => (
          <path
            key={i}
            d={`M2 ${26 + i * 3.2} C 11 ${22 + i * 3.2}, 22 ${30 + i * 3.2}, 34 ${25 + i * 3.2}`}
            fill="none"
            stroke="#5b4210"
            strokeOpacity={0.28 - i * 0.04}
            strokeWidth="0.6"
          />
        ))}
        {/* ribbed crimp, top and bottom */}
        <rect x="4" y="2" width="28" height="4.5" fill="url(#bm-rib)" />
        <rect x="4" y="37.5" width="28" height="4.5" fill="url(#bm-rib)" />
        {/* lime security strip */}
        <rect x="4" y="15" width="28" height="2.6" fill="#D9F95B" />
        <rect x="4" y="15" width="28" height="2.6" fill="#D9F95B" opacity="0.6" filter="blur(1.2px)" />
        <rect x="4" y="2" width="28" height="40" fill="url(#bm-shine)" />
      </g>
      <rect x="4" y="2" width="28" height="40" rx="3.5" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="0.8" />
    </svg>
  )
}
