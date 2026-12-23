export function RunnerFigure({ color }: { color: string }) {
  return (
    <g fill={color} stroke="#211065" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
      <path d="M12 20Q20 17 28 20L31 34Q31 38 27 39L25 32 25 48Q25 53 20 51L18 41 16 51Q11 54 10 49L11 33 8 39Q4 38 5 34Z" />
      <path d="M15 18v6q4 4 9 0v-6" />
      <ellipse cx="20" cy="13" rx="9" ry="10" />
      <path d="M15 9q1-3 4-3M14 24l2-1" fill="none" stroke="#fff" strokeOpacity=".65" strokeWidth="2.7" />
    </g>
  )
}

export function ShopIllustration({ crowd }: { crowd: boolean }) {
  return (
    <svg viewBox="0 0 100 76" aria-hidden="true">
      {crowd ? <>
        <path d="M12 55Q15 35 34 35h36Q88 38 92 55L81 69H24Z" fill="#ffbb3d" stroke="#3b176d" strokeWidth="3" />
        <g transform="translate(7 8) scale(.84)"><RunnerFigure color="#19eab5" /></g>
        <g transform="translate(59 8) scale(.84)"><RunnerFigure color="#7e73ff" /></g>
        <g transform="translate(29 9)"><RunnerFigure color="#43baff" /></g>
        <path d="M83 6v18M74 15h18" stroke="#381675" strokeWidth="8" strokeLinecap="round" />
        <path d="M83 6v18M74 15h18" stroke="#f9ff77" strokeWidth="4" strokeLinecap="round" />
      </> : <>
        <g transform="translate(7 16) rotate(-16 20 25) scale(.83)"><RunnerFigure color="#ff5cad" /></g>
        <g transform="translate(59 12) rotate(17 20 25) scale(.83)"><RunnerFigure color="#33f7d0" /></g>
        <g transform="translate(27 1) scale(1.14)"><RunnerFigure color="#7273ff" /></g>
        <path d="M14 9l2 5 5 2-5 2-2 5-2-5-5-2 5-2ZM86 53l2 5 5 2-5 2-2 5-2-5-5-2 5-2Z" fill="#fff374" />
      </>}
    </svg>
  )
}

export function ShopLock() {
  return (
    <svg viewBox="0 0 24 24" className="shop-lock" aria-hidden="true">
      <path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" strokeWidth="2.5" />
      <rect x="4" y="9" width="16" height="13" rx="3" fill="currentColor" />
      <path d="M12 14v4" stroke="#321772" strokeWidth="2" strokeLinecap="round" />
    </svg>
  )
}
