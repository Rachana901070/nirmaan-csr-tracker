// Decorative artwork (Task 19a.2 revision). Original, hand-drawn SVG, no external images: a leaf mark, soft
// waves for the sidebar and summary tile, and a quiet countryside scene (hills, trees, a village house,
// people walking) for page headers. All of it is aria-hidden: it carries no information.

/** Leaf mark in a soft circle, used as the portal's logo. */
export function LeafMark({ size = 40, tone = "dark" }: { size?: number; tone?: "dark" | "light" }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`leaf-${tone}`} x1="0" y1="1" x2="1" y2="0">
          <stop offset="0" stopColor="#2f855a" />
          <stop offset="1" stopColor="#8bd17c" />
        </linearGradient>
      </defs>
      <circle cx="20" cy="20" r="19" fill={tone === "dark" ? "#ffffff" : "#e6f4f1"} />
      <circle cx="20" cy="20" r="19" fill="none" stroke={tone === "dark" ? "rgba(255,255,255,.5)" : "#b9e0d6"} />
      <path d="M12 28c-1.8-7.5 2.6-15 15-17 .9 9.6-4.2 17.6-15 17Z" fill={`url(#leaf-${tone})`} />
      <path d="M12.5 27.5c3.2-4.6 7-8.3 11.5-11.6" stroke="#ffffff" strokeWidth="1.4" strokeLinecap="round" fill="none" opacity=".85" />
      <path d="M17 22.6l-2.6-3.2M20.3 19.6l-1.2-3.6M19.6 23.4l3.8-.4" stroke="#ffffff" strokeWidth="1" strokeLinecap="round" opacity=".6" />
    </svg>
  );
}

/** Layered waves for the teal sidebar. */
export function SidebarWaves() {
  return (
    <svg
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[min(70%,40rem)] w-full"
      viewBox="0 0 256 520"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <path d="M0 150C70 95 150 205 256 120V520H0Z" fill="#5eead4" opacity=".06" />
      <path d="M0 250C80 190 160 300 256 225V520H0Z" fill="#ffffff" opacity=".045" />
      <path d="M0 330C90 270 170 380 256 300V520H0Z" fill="#99f6e4" opacity=".07" />
      <path d="M-10 120C70 60 160 170 270 90" stroke="#ffffff" strokeOpacity=".09" strokeWidth="1.5" fill="none" />
      <path d="M-10 205C80 140 170 255 270 175" stroke="#ffffff" strokeOpacity=".07" strokeWidth="1.5" fill="none" />
      <path d="M-10 290C60 240 180 330 270 265" stroke="#5eead4" strokeOpacity=".12" strokeWidth="1.5" fill="none" />
    </svg>
  );
}

/** Soft waves in the corner of the Summary tile. */
export function SummaryWave() {
  return (
    <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 300 110" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M120 110C170 80 220 105 300 60V110Z" fill="#ffffff" opacity=".55" />
      <path d="M170 110C220 92 250 100 300 82V110Z" fill="#99f6e4" opacity=".35" />
    </svg>
  );
}

/** Countryside scene for page headers: hills, trees, a house and people, fading out to the left. */
export function HeaderIllustration({ className = "" }: { className?: string }) {
  return (
    <svg
      className={`pointer-events-none ${className}`}
      viewBox="0 0 680 150"
      preserveAspectRatio="xMaxYMax meet"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id="hdr-fade" x1="0" x2="1">
          <stop offset="0" stopColor="#fff" stopOpacity="0" />
          <stop offset=".35" stopColor="#fff" stopOpacity="1" />
        </linearGradient>
        <mask id="hdr-mask">
          <rect width="680" height="150" fill="url(#hdr-fade)" />
        </mask>
        <linearGradient id="hdr-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#e8f6f1" stopOpacity="0" />
          <stop offset="1" stopColor="#dff1ea" />
        </linearGradient>
      </defs>
      <g mask="url(#hdr-mask)">
        <rect width="680" height="150" fill="url(#hdr-sky)" />
        {/* far hills */}
        <path d="M0 150C90 92 170 104 260 86C350 68 430 96 520 70C590 50 640 64 680 52V150Z" fill="#cde9df" />
        <circle cx="300" cy="80" r="9" fill="#b6dccd" />
        <circle cx="316" cy="84" r="7" fill="#b6dccd" />
        <circle cx="402" cy="78" r="8" fill="#b6dccd" />
        {/* middle hills */}
        <path d="M110 150C220 108 330 120 430 108C520 98 600 112 680 100V150Z" fill="#acd8c6" />
        {/* village path */}
        <path d="M455 150C470 132 500 124 540 118" stroke="#e9f3ec" strokeWidth="6" fill="none" strokeLinecap="round" />
        {/* small trees on the hills */}
        <g fill="#7fbf9c">
          <circle cx="200" cy="112" r="10" />
          <circle cx="214" cy="116" r="7" />
          <circle cx="360" cy="104" r="9" />
          <circle cx="372" cy="108" r="6" />
        </g>
        <g stroke="#6b8f71" strokeWidth="2">
          <path d="M200 122v8M360 113v7" />
        </g>
        {/* house */}
        <rect x="474" y="96" width="44" height="26" rx="2" fill="#f4e7cc" />
        <path d="M468 98l28-22 28 22Z" fill="#e3a77a" />
        <rect x="490" y="106" width="10" height="16" rx="1" fill="#a7744f" />
        <rect x="505" y="103" width="8" height="7" rx="1" fill="#9fd1e6" />
        <rect x="479" y="103" width="8" height="7" rx="1" fill="#9fd1e6" />
        {/* big tree */}
        <path d="M624 150V74" stroke="#6b5a45" strokeWidth="6" strokeLinecap="round" />
        <path d="M624 96l-16-12M624 88l14-10" stroke="#6b5a45" strokeWidth="3" strokeLinecap="round" />
        <g fill="#5fae86">
          <circle cx="600" cy="62" r="22" />
          <circle cx="628" cy="46" r="26" />
          <circle cx="656" cy="62" r="22" />
        </g>
        <g fill="#4f9d76">
          <circle cx="612" cy="74" r="16" />
          <circle cx="646" cy="76" r="15" />
        </g>
        <g fill="#73c095" opacity=".9">
          <circle cx="620" cy="40" r="10" />
          <circle cx="646" cy="52" r="8" />
        </g>
        {/* people walking */}
        <g fill="#2f6f5e">
          <circle cx="548" cy="108" r="3.2" />
          <rect x="545" y="112" width="6" height="14" rx="3" />
          <circle cx="560" cy="112" r="2.6" />
          <rect x="557.5" y="115.5" width="5" height="10" rx="2.5" />
          <circle cx="580" cy="104" r="3.4" />
          <rect x="577" y="108" width="6.4" height="16" rx="3.2" />
          <circle cx="592" cy="106" r="3" />
          <rect x="589.2" y="109.6" width="5.8" height="14.4" rx="2.9" />
        </g>
        {/* front grass */}
        <path d="M380 150C460 136 560 140 680 128V150Z" fill="#8ccaa9" />
      </g>
    </svg>
  );
}

/** Page-header art (UI refinements 03, decision U5): four programme tiles (education, skills, women's empowerment,
 *  agriculture) on a sky-blue arc, in the Nirmaan logo colours. An original drawing that echoes the logo's tiles;
 *  it does not copy the logo. Fades out to the left so it never competes with the title. */
export function ProgrammeTilesArt({ className = "" }: { className?: string }) {
  const leaf = (y: number) => `M25 ${y}c-6-2-8-6-8-9c5 0 8 3 8 9zM25 ${y}c6-2 8-6 8-9c-5 0-8 3-8 9z`;
  return (
    <svg className={`pointer-events-none ${className}`} viewBox="0 0 560 150" preserveAspectRatio="xMaxYMax meet" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="pt-wash" x1="0" x2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0" />
          <stop offset=".4" stopColor="#eaf7fc" />
          <stop offset="1" stopColor="#d9f1fa" />
        </linearGradient>
      </defs>
      <rect width="560" height="150" fill="url(#pt-wash)" />
      <path d="M120 150C230 70 450 60 560 92V150Z" fill="#00b1e3" opacity=".12" />
      <path d="M170 140C280 84 440 78 540 104" stroke="#00b1e3" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".85" />
      {/* Education */}
      <g transform="translate(262 40)">
        <rect width="50" height="62" rx="10" fill="#003c7a" />
        <g stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M13 42v-14h12a4 4 0 0 1 4 4v14a4 4 0 0 0-4-4z" />
          <path d="M37 42v-14h-8" />
          <circle cx="25" cy="18" r="5" />
        </g>
      </g>
      {/* Skills */}
      <g transform="translate(320 30)">
        <rect width="50" height="62" rx="10" fill="#fcb900" />
        <g stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round">
          <path d="M17 46l14-18" />
          <path d="M29 20a7 7 0 1 0 6 10l-4-2-1-5z" />
        </g>
      </g>
      {/* Women's empowerment */}
      <g transform="translate(378 30)">
        <rect width="50" height="62" rx="10" fill="#dc0019" />
        <g stroke="#fff" strokeWidth="2.6" fill="none" strokeLinecap="round">
          <circle cx="25" cy="24" r="9" />
          <path d="M25 33v15M19 42h12" />
        </g>
      </g>
      {/* Agriculture */}
      <g transform="translate(436 40)">
        <rect width="50" height="62" rx="10" fill="#4aa223" />
        <g stroke="#fff" strokeWidth="2.4" fill="none" strokeLinecap="round">
          <path d="M25 50V16" />
          <path d={`${leaf(22)}${leaf(32)}${leaf(42)}`} />
        </g>
      </g>
    </svg>
  );
}

/** Soft teal waves along the bottom of the phone menu panel, echoing the desktop sidebar. */
export function MenuWave() {
  return (
    <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-12 w-full" viewBox="0 0 288 48" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <path d="M0 22C60 4 120 36 200 18C240 9 270 14 288 10V48H0Z" fill="#ccfbf1" opacity=".6" />
      <path d="M0 34C70 20 140 46 220 30C250 24 272 28 288 24V48H0Z" fill="#99f6e4" opacity=".45" />
    </svg>
  );
}
