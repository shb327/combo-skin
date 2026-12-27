/** On a phone held upright the first-person view is too narrow for the knife and gloves: the 3D
 * window covers it with this screen, which asks to turn the phone (spec 043). */
export function RotateScreen() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-7 px-8 bg-background text-center">
      {/* A phone caught mid-turn, between two arrows running clockwise. */}
      <svg
        aria-hidden="true"
        viewBox="-4 -4 128 128"
        fill="none"
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="w-[43vw] max-w-64"
      >
        <g transform="rotate(45 60 60)" className="stroke-white">
          <rect x="38" y="21" width="44" height="78" rx="8" />
          <path d="M55 30h10" />
        </g>
        <g className="stroke-accent">
          <path d="M6.5 52.5A54 54 0 0 1 52.5 6.5M40.7 1L52.5 6.5L45.5 17.5" />
          <path d="M113.5 67.5A54 54 0 0 1 67.5 113.5M79.3 119L67.5 113.5L74.5 102.5" />
        </g>
      </svg>
      <div className="flex flex-col gap-3">
        <p className="text-white text-lg font-semibold text-balance">Rotate your phone to see the combo</p>
        <p className="text-white/60 text-sm text-balance">Turn off rotation lock if the screen doesn't turn.</p>
      </div>
    </div>
  )
}
