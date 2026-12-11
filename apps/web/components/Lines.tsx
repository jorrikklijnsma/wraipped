/** The brand motif in SVG: 52 lines, one per week, bending around a lens. Pure markup, no script. */
export function Lines({ count = 26, className, lens = 'var(--color-lime)', bend = 0.12 }: { count?: number; className?: string; lens?: string | null; bend?: number }) {
  const W = 600, H = 600, rows: string[] = [];
  for (let k = 0; k < count; k++) {
    const y0 = 30 + (k * (H - 60)) / (count - 1);
    const side = Math.sign(y0 - H / 2) || 1;
    const pts: string[] = [];
    for (let i = 0; i <= 60; i++) {
      const x = (W * i) / 60;
      const b = Math.exp(-(((x - W / 2) / (W * 0.2)) ** 2)) * Math.exp(-(((y0 - H / 2) / (H * 0.28)) ** 2));
      pts.push(`${x.toFixed(1)},${(y0 + side * b * H * bend).toFixed(1)}`);
    }
    rows.push(pts.join(' '));
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={className} aria-hidden="true" preserveAspectRatio="xMidYMid slice">
      <g fill="none" stroke="currentColor" strokeWidth={(H / count) * 0.3} strokeLinecap="round">
        {rows.map((p, i) => <polyline key={i} points={p} />)}
      </g>
      {lens && <circle cx={W / 2} cy={H / 2} r={H * 0.07} fill={lens} />}
    </svg>
  );
}
