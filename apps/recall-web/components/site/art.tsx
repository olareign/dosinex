/* The line drawings behind the public pages. Decoration only, so screen readers skip them. */

const range = (n: number) => Array.from({ length: n }, (_, i) => i);
function Art({
  box,
  top,
  width = 1.3,
  children,
}: {
  box: string;
  top?: boolean;
  width?: number;
  children: React.ReactNode;
}) {
  return (
    <svg
      className="art"
      viewBox={`0 0 ${box}`}
      preserveAspectRatio={top ? "xMidYMin slice" : "xMidYMid slice"}
      fill="none"
      stroke="currentColor"
      strokeWidth={width}
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const Waves = () => (
  <Art box="1440 1000">
    {range(16).map((i) => (
      <path
        key={i}
        d={`M-40 ${300 + i * 26} C 260 ${120 + i * 34}, 520 ${560 + i * 14}, 800 ${330 + i * 24} S 1260 ${140 + i * 36}, 1500 ${380 + i * 20}`}
        strokeOpacity={0.34 - i * 0.018}
      />
    ))}
  </Art>
);

export const Contours = () => (
  <Art box="1440 1100" top>
    {[
      [180, 170, -1],
      [1310, 900, 1],
    ].map(([x, y, way]) =>
      range(11).map((i) => (
        <ellipse
          key={`${x}-${i}`}
          cx={x + way * i * 4}
          cy={y - way * i * 3}
          rx={70 + i * 46}
          ry={46 + i * 31}
          transform={`rotate(-18 ${x} ${y})`}
          strokeOpacity={(0.26 - i * 0.02).toFixed(2)}
        />
      )),
    )}
  </Art>
);

export const Rings = () => (
  <Art box="1200 480">
    {range(13).map((i) => (
      <circle key={i} cx="80" cy="470" r={60 + i * 58} strokeOpacity={(0.3 - i * 0.02).toFixed(2)} />
    ))}
  </Art>
);

export const Ripples = () => (
  <Art box="700 540" width={1.5}>
    {range(6).map((i) => (
      <circle
        key={i}
        cx="350"
        cy="270"
        r={90 + i * 70}
        strokeOpacity={(0.35 - i * 0.05).toFixed(2)}
        strokeDasharray={i % 2 ? "5 11" : undefined}
      />
    ))}
    <circle cx="350" cy="270" r="46" fill="currentColor" stroke="none" opacity=".14" />
  </Art>
);

export const Slopes = () => (
  <Art box="1440 900">
    {range(16).map((i) => (
      <path key={i} d={`M${-160 + i * 110} -10L${70 + i * 110} 910`} strokeOpacity=".05" />
    ))}
    {range(4).map((i) => (
      <path
        key={`w${i}`}
        d={`M-20 ${620 + i * 40}C240 ${550 + i * 40},460 ${690 + i * 40},720 ${620 + i * 40}S1200 ${550 + i * 40},1460 ${620 + i * 40}`}
        strokeOpacity={(0.2 - i * 0.035).toFixed(3)}
        strokeDasharray="3 9"
      />
    ))}
  </Art>
);
