/** Un mismo motivo para el acceso y la mesa de trabajo. Geometría estática, sin WebGL ni reloj. */
export function OrbitaCentral() {
  return (
    <svg className="orbita-central" viewBox="-186 -125 372 250" aria-hidden="true" fill="none" stroke="currentColor">
      <g strokeWidth=".6">
        <circle r="110" opacity=".38" strokeDasharray="1 5"/>
        <circle r="100" opacity=".2"/>
        <path d="M-173 0H173M0-120V120" opacity=".25" strokeDasharray="3 4" />
        <g className="oc-eje">
          {Array.from({ length: 33 }, (_, i) => (
            <ellipse key={i} rx={90 - i * .46} ry={15 + i * .82} opacity={.28 + i * .016} transform={`rotate(${i * 5.625})`} />
          ))}
        </g>
        <g transform="rotate(-19)">
          <ellipse rx="167" ry="36" opacity=".7" />
          <ellipse rx="147" ry="27" opacity=".45" strokeDasharray="6 7" />
          <path d="M-167 0a167 36 0 0 0 334 0" strokeWidth="1.2" />
          <circle cx="-130" cy="22.59" r="3" fill="currentColor" />
          <circle cx="146" cy="-17.48" r="4" fill="currentColor" />
          <circle cx="146" cy="-17.48" r="8" />
        </g>
        <path d="M-5-110h10M-110-5v10M-5 110h10M110-5v10" />
        <circle r="10" strokeDasharray="2 2"/><circle r="3" fill="currentColor"/>
      </g>
    </svg>
  );
}
