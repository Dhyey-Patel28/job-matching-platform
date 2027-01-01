const S = 20;

const palettes = {
  job: ["#ffc42e", "#14213d", "#ff6b4a", "#ffffff", "#8cc4ff"],
  candidate: ["#14213d", "#8cc4ff", "#ffc42e", "#ff6b4a", "#ffffff"],
};

/** Small seeded generator: the same name always draws the same artwork. */
function random(seed: string) {
  let h = 2166136261;
  for (const char of seed.trim().toLowerCase()) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

const shapes = [
  `M0 0H${S}A${S} ${S} 0 0 1 0 ${S}Z`, // quarter circle
  `M0 0H${S}A${S / 2} ${S / 2} 0 0 1 0 0Z`, // half circle
  `M0 0A${S} ${S} 0 0 1 ${S} ${S}A${S} ${S} 0 0 1 0 0Z`, // leaf
  `M0 0H${S}L0 ${S}Z`, // triangle
  `M0 ${S / 2}a${S / 2} ${S / 2} 0 1 0 ${S} 0a${S / 2} ${S / 2} 0 1 0 -${S} 0Z`, // circle
  `M0 0H${S}V4H0ZM0 8H${S}V12H0ZM0 16H${S}V${S}H0Z`, // stripes
];

export default function BadgeArt({
  seed,
  kind,
  columns = 8,
  rows = 2,
  className = "",
}: {
  seed: string;
  kind: keyof typeof palettes;
  columns?: number;
  rows?: number;
  className?: string;
}) {
  const next = random(seed || kind);
  const colors = palettes[kind];
  return (
    <svg
      viewBox={`0 0 ${columns * S} ${rows * S}`}
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      className={className}
    >
      {Array.from({ length: columns * rows }, (_, i) => {
        // The first color is the badge's own, so it stays dominant.
        const back = next() < 0.5 ? 0 : 1 + Math.floor(next() * (colors.length - 1));
        const front = (back + 1 + Math.floor(next() * (colors.length - 1))) % colors.length;
        const shape = shapes[Math.floor(next() * shapes.length)];
        const turn = Math.floor(next() * 4) * 90;
        return (
          <g key={i} transform={`translate(${(i % columns) * S} ${Math.floor(i / columns) * S})`}>
            <rect width={S + 0.2} height={S + 0.2} fill={colors[back]} />
            <path d={shape} fill={colors[front]} transform={`rotate(${turn} ${S / 2} ${S / 2})`} />
          </g>
        );
      })}
    </svg>
  );
}
