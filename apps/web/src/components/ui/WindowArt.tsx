import { useId, type ReactNode } from "react";

/** What the work is about decides what stands in the window. The first match wins. */
const trades: [name: Trade, words: RegExp][] = [
  ["food", /cook|chef|kitchen|bak(e|er|ing)|barista|caf[eé]|restaurant|dishwash|server\b|food/i],
  ["care", /pharma|nurs|health|care ?giver|home care|clinic|dental|medical|patient|vet(erinary)?\b/i],
  ["plants", /flor|flower|garden|landscap|plant/i],
  ["learn", /teach|tutor|school|librar|child|early years|training/i],
  ["move", /driv|deliver|courier|bike|bicycle|logistic|dispatch/i],
  ["build", /electric|carpent|plumb|repair|mechanic|warehouse|stockroom|forklift|maintenance|construct|install/i],
  ["art", /design|photo|event|music|art\b|arts|video|stage|theat/i],
  ["shop", /retail|store|shop|sales assoc|cashier|tailor|cloth|front desk|hotel|porter/i],
  ["desk", /./],
];
type Trade = "food" | "care" | "plants" | "learn" | "move" | "build" | "art" | "shop" | "desk";
export const tradeOf = (text: string): Trade => trades.find(([, words]) => words.test(text))?.[0] ?? "desk";

/** The same name always gets the same colors. */
function hash(text: string) {
  let h = 2166136261;
  for (const char of text.trim().toLowerCase()) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return (h ^ (h >>> 15)) >>> 0;
}

const awnings = [["#c8442f", "#f6e7cf"], ["#1f6b57", "#f3e6cc"], ["#d99a1e", "#fbf0d8"], ["#2f4f9a", "#f1e8d6"], ["#8c2f4d", "#f5e2d3"], ["#33424f", "#efe3cd"]];
const curtains = ["#b4503d", "#3d7a68", "#c68a2c", "#5668a8", "#94506e", "#8a7a5c"];
const walls = ["#3a2340", "#2b2a55", "#40283a", "#263052"];

// Things stand on y = 0 and are lit from behind, so they are dark with a warm edge.
const D = "#43222b", M = "#743a30", R = "#b3492f", G = "#2c5a45", L = "#4d8357", C = "#fbe3b4", B = "#38518c", Y = "#d38b22";
const things: Record<Trade, [ReactNode, ReactNode]> = {
  food: [
    <g key="a"><path d="M2-15H38V-3Q38 0 35 0H5Q2 0 2-3Z" fill={D} /><path d="M0-17H40V-14H0Z" fill={M} /><path d="M17-21H23V-17H17ZM-5-12H2V-9H-5ZM38-12H45V-9H38Z" fill={D} /><path d="M52-6Q52-15 66-15T80-6Q80 0 76 0H56Q52 0 52-6Z" fill={Y} /><path d="M58-13L62-6M65-14L69-6M72-13L75-7" stroke={C} strokeWidth="1.6" opacity=".7" /></g>,
    <g key="b"><path d="M0-34H40V-27H36V-6H40V0H0V-6H4V-27H0Z" fill={D} /><path d="M9-27H31V-8H9Z" fill={M} /><path d="M14-27H18V-21H14ZM23-27H27V-21H23Z" fill={C} opacity=".8" /><path d="M13-14H20V-8H13ZM22-14H29V-8H22Z" fill={C} /><path d="M6-40H14V-34H6ZM17-40H25V-34H17ZM28-40H36V-34H28Z" fill={R} /><path d="M50-5H64V0H50ZM51-11H63V-6H51ZM52-17H62V-12H52Z" fill={C} /></g>,
  ],
  care: [
    <g key="a"><path d="M0-22H12V0H0ZM16-28H26V0H16ZM30-19H44V0H30Z" fill={M} /><path d="M2-27H10V-22H2ZM18-33H24V-28H18ZM32-23H42V-19H32Z" fill={C} /><path d="M0-15H12V-6H0ZM16-20H26V-9H16ZM30-14H44V-5H30Z" fill={C} opacity=".75" /><path d="M54-14H76Q76-3 68-2V0H62V-2Q54-3 54-14Z" fill={G} /><path d="M66-15L78-29L81-27L71-14Z" fill={D} /></g>,
    <g key="b"><path d="M0-26H30V0H0Z" fill={C} /><path d="M12-21H18V-16H23V-10H18V-5H12V-10H7V-16H12Z" fill={G} /><path d="M36-13H58V0H36ZM39-23H55V-14H39Z" fill={B} /><path d="M36-8H58V-5H36ZM39-19H55V-16H39Z" fill={C} opacity=".6" /></g>,
  ],
  plants: [
    <g key="a"><path d="M4-16H22L19 0H7Z" fill={B} /><path d="M13-16Q8-30 0-34M13-16Q13-32 14-42M13-16Q19-30 27-33M13-16Q10-28 7-41M13-16Q18-30 20-39" stroke={L} strokeWidth="2" fill="none" /><g fill={R}><circle cx="0" cy="-35" r="5" /><circle cx="14" cy="-43" r="5.5" /><circle cx="27" cy="-34" r="5" /></g><g fill={Y}><circle cx="7" cy="-40" r="3.6" /><circle cx="21" cy="-39" r="3.8" /></g><path d="M42-14H64L60 0H46Z" fill={M} /><path d="M53-13Q36-20 38-34Q52-30 53-13Q50-34 60-42Q66-28 53-13Q64-30 74-26Q70-14 53-13Z" fill={G} /></g>,
    <g key="b"><path d="M0-12H16L13 0H3Z" fill={R} /><path d="M8-12Q-6-18-4-28Q8-26 8-12Q10-30 20-30Q22-18 8-12Z" fill={L} /><path d="M28-22H46V0H28Z" fill={D} /><path d="M37-22Q30-38 24-40M37-22Q37-40 38-48M37-22Q44-38 50-39" stroke={L} strokeWidth="2" fill="none" /><g fill={C}><circle cx="24" cy="-41" r="5" /><circle cx="38" cy="-49" r="5.5" /><circle cx="50" cy="-40" r="5" /></g><g fill={Y}><circle cx="24" cy="-41" r="1.8" /><circle cx="38" cy="-49" r="2" /><circle cx="50" cy="-40" r="1.8" /></g></g>,
  ],
  learn: [
    <g key="a"><path d="M0-6H40V0H0Z" fill={R} /><path d="M4-12H38V-6H4Z" fill={B} /><path d="M1-18H34V-12H1Z" fill={Y} /><path d="M46-32H53V0H46ZM55-36H61V0H55ZM63-30H71V0H63Z" fill={G} /><path d="M55-36H61V0H55Z" fill={M} /><path d="M46-26H53V-23H46ZM63-24H71V-21H63ZM55-30H61V-27H55Z" fill={C} opacity=".8" /></g>,
    <g key="b"><path d="M14-6H26V-3H32V0H8V-3H14Z" fill={D} /><circle cx="20" cy="-22" r="15" fill={B} /><path d="M10-29Q17-35 22-31T18-22T10-20ZM24-20Q32-24 33-17T25-10Z" fill={L} /><path d="M20-40A18 18 0 0 1 20-4" fill="none" stroke={Y} strokeWidth="2" /><path d="M46-14H60V0H46Z" fill={C} /><path d="M48-14V-27M53-14V-31M58-14V-25" stroke={R} strokeWidth="3" /></g>,
  ],
  move: [
    <g key="a" fill="none" stroke={D} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round"><circle cx="14" cy="-13" r="12" /><circle cx="60" cy="-13" r="12" /><path d="M14-13L26-34H50L36-13H14M26-34L36-13M50-34L60-13M50-34L48-41H56M22-38H31" stroke={R} /><path d="M2-29H18V-40H2Z" fill={Y} stroke="none" /></g>,
    <g key="b"><path d="M0-22H32V0H0Z" fill={Y} /><path d="M13-22H19V-11H13Z" fill={C} /><path d="M6-38H28V-23H6Z" fill={M} /><path d="M15-38H19V-31H15Z" fill={C} /><path d="M38-15H60V0H38Z" fill={M} /><path d="M47-15H51V-7H47Z" fill={C} /></g>,
  ],
  build: [
    <g key="a"><path d="M0-18H44V0H0Z" fill={R} /><path d="M0-18H44V-13H0Z" fill={D} /><path d="M13-18V-26H31V-18" fill="none" stroke={D} strokeWidth="3" /><path d="M18-15H26V-9H18Z" fill={C} /><path d="M54 0L59-46M74 0L69-46M55-9H73M56-18H72M57-27H71M58-36H70" stroke={D} strokeWidth="2.8" /></g>,
    <g key="b"><path d="M0-18H28V0H0ZM30-18H58V0H30ZM14-37H42V-20H14Z" fill={M} /><path d="M0-10H28V-8H0ZM30-10H58V-8H30ZM14-29H42V-27H14Z" fill={C} opacity=".55" /><path d="M11-18H17V-11H11ZM41-18H47V-11H41ZM25-37H31V-30H25Z" fill={Y} /></g>,
  ],
  art: [
    <g key="a"><path d="M20-26L6 0M26-26L40 0M23-26V0" stroke={D} strokeWidth="2.6" /><path d="M8-43H38V-25H8Z" fill={D} /><path d="M14-48H26V-43H14Z" fill={D} /><circle cx="23" cy="-34" r="7" fill={C} /><circle cx="23" cy="-34" r="4" fill={B} /><path d="M50-13H64V0H50Z" fill={G} /><path d="M53-13V-26M58-13V-31M62-13V-24" stroke={Y} strokeWidth="2.4" /></g>,
    <g key="b"><path d="M20-44L4 0M32-44L48 0M8-10H44" stroke={M} strokeWidth="2.6" /><path d="M4-41H48V-13H4Z" fill={C} /><path d="M4-20L18-32L28-22L36-29L48-18V-13H4Z" fill={B} /><circle cx="36" cy="-35" r="3.6" fill={R} /></g>,
  ],
  shop: [
    <g key="a"><path d="M14-6V0M6 0H22" stroke={D} strokeWidth="2.6" /><path d="M4-41L11-45Q14-42 17-45L24-41L30-31L24-28V-5H4V-28L-2-31Z" fill={R} /><path d="M40-20H64V0H40Z" fill={C} /><path d="M46-20V-25Q46-29 52-29T58-25V-20" fill="none" stroke={D} strokeWidth="2" /><path d="M47-13H57V-10H47Z" fill={G} /></g>,
    <g key="b"><path d="M0-6H34V0H0Z" fill={B} /><path d="M2-12H32V-6H2Z" fill={C} /><path d="M1-18H33V-12H1Z" fill={Y} /><path d="M4-24H30V-18H4Z" fill={G} /><path d="M52-6V0M44 0H60" stroke={D} strokeWidth="2.6" /><path d="M46-42H58L64-5H40Z" fill={M} /></g>,
  ],
  desk: [
    <g key="a"><path d="M2-35H50V-7H2Z" fill={D} /><path d="M5-32H47V-10H5Z" fill={B} /><path d="M10-27H26M10-22H36M10-17H30" stroke={C} strokeWidth="2" opacity=".85" /><path d="M22-7H30V-2H37V0H15V-2H22Z" fill={D} /><path d="M60-12H70V0H60ZM70-9H74V-4H70Z" fill={R} /></g>,
    <g key="b"><path d="M0-5H30V0H0Z" fill={B} /><path d="M3-10H28V-5H3Z" fill={C} /><path d="M46-2V-20L36-34" fill="none" stroke={D} strokeWidth="2.6" /><path d="M38-2H54V0H38Z" fill={D} /><path d="M26-32L38-41L44-31Q34-24 26-32Z" fill={Y} /></g>,
  ],
};

/**
 * A lit window at dusk: a shop front for a job, a home for a person.
 * `--like` and `--pass` (0 to 1), set by the deck on a parent, turn the light up or out.
 */
export default function WindowArt({ kind, seed, about, close = false, whole = false, className = "" }: {
  kind: "job" | "candidate";
  /** Name the colors come from, so each company or person keeps its own. */
  seed: string;
  /** Words about the work, which decide what is in the window. */
  about: string;
  /** Step up to the glass, for small pictures. */
  close?: boolean;
  /** Never crop the window. The wall carries on to fill a wide, low space. */
  whole?: boolean;
  className?: string;
}) {
  const id = useId().replace(/[^\w]/g, "");
  const n = hash(seed || kind);
  const url = (name: string) => `url(#${id}${name})`;
  const [first, second] = things[tradeOf(about)];
  const [awning, stripe] = awnings[n % awnings.length];
  const cloth = curtains[(n >>> 3) % curtains.length];
  const wall = walls[(n >>> 6) % walls.length];
  const job = kind === "job";
  const [x, y, w, h] = job ? [24, 50, 304, 94] : [92, 18, 168, 116];
  const floor = y + h;

  return (
    <svg viewBox={!close ? "0 0 352 168" : job ? "34 32 116 112" : "84 10 184 136"} preserveAspectRatio={whole ? "xMidYMid meet" : "xMidYMid slice"} overflow={whole ? "visible" : "hidden"} aria-hidden="true" className={className}>
      <defs>
        <linearGradient id={`${id}room`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#ffdf95" /><stop offset=".6" stopColor="#ffb75c" /><stop offset="1" stopColor="#ec8a45" /></linearGradient>
        <radialGradient id={`${id}lamp`}><stop stopColor="#fffbe8" /><stop offset=".18" stopColor="#fff0bd" stopOpacity=".85" /><stop offset="1" stopColor="#ffdf95" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}spill`}><stop stopColor="#ffb765" stopOpacity=".75" /><stop offset="1" stopColor="#ff9d57" stopOpacity="0" /></radialGradient>
        <linearGradient id={`${id}wall`} x1="0" y1="0" x2="0" y2="1"><stop stopColor={wall} /><stop offset="1" stopColor="#171736" /></linearGradient>
        <pattern id={`${id}brick`} width="22" height="12" patternUnits="userSpaceOnUse"><path d="M0 .5H22M0 6.5H22M5.500 0V6M16.500 6V12" stroke="#0c0d26" strokeOpacity=".42" /></pattern>
        <clipPath id={`${id}glass`}><rect x={x} y={y} width={w} height={h} /></clipPath>
      </defs>

      <rect x="-400" width="1152" height="168" fill={url("wall")} />
      <rect x="-400" width="1152" height="168" fill={url("brick")} />
      <ellipse cx="176" cy={y + h / 2} rx={w * 0.72} ry={h * 1.05} fill={url("spill")} style={{ opacity: "calc(.5 + .5 * var(--like, 0) - .5 * var(--pass, 0))" }} />
      {!job && [-64, 316].map((side) => (
        <g key={side}>
          <rect x={side} y="22" width="100" height="108" fill="#121536" stroke="#4a4368" strokeWidth="5" />
          <path d={`M${side + 50} 22V130M${side} 72H${side + 100}`} stroke="#4a4368" strokeWidth="3.500" />
          <path d={`M${side + 58} 66L${side + 92} 28`} stroke="#8fa3e0" strokeOpacity=".22" strokeWidth="7" />
        </g>
      ))}

      <g clipPath={url("glass")}>
        <rect x={x} y={y} width={w} height={h} fill={url("room")} />
        {job ? (
          <>
            <g fill="#a9562f" opacity=".5">
              <path d="M40 80H140V83H40ZM212 80H312V83H212Z" />
              {[46, 58, 70, 84, 98, 112, 124, 218, 232, 244, 258, 272, 286, 300].map((at, i) => <rect key={at} x={at} y={80 - 6 - ((n >>> i) % 3) * 3} width={i % 3 ? 7 : 9} height={6 + ((n >>> i) % 3) * 3} rx="1" />)}
            </g>
            {[108, 244].map((at) => (
              <g key={at}><circle cx={at} cy="80" r="50" fill={url("lamp")} /><path d={`M${at} 46V66`} stroke={D} strokeWidth="1.600" /><path d={`M${at - 11} 77Q${at - 9} 66 ${at} 66T${at + 11} 77Z`} fill={D} /><ellipse cx={at} cy="78" rx="5" ry="3.500" fill="#fffdf0" /></g>
            ))}
            <rect x={x} y={floor - 14} width={w} height="14" fill="#5b2d2b" />
            <rect x={x} y={floor - 16} width={w} height="3" fill="#c77a45" />
            <g transform={`translate(54 ${floor - 16})`}>{first}</g>
            <g transform={`translate(228 ${floor - 16})`}>{second}</g>
          </>
        ) : (
          <>
            <g fill="none" stroke="#a9562f" strokeWidth="2.200" opacity=".55"><rect x="190" y="32" width="26" height="20" /><path d="M194 48L201 40L206 45L212 37" /></g>
            <circle cx={n & 1 ? 146 : 176} cy="54" r="64" fill={url("lamp")} />
            <g transform={`translate(${n & 1 ? 146 : 176} 0)`}><path d="M0 14V38" stroke={D} strokeWidth="1.600" /><path d="M-15 52Q-12 38 0 38T15 52Z" fill={cloth} /><ellipse cy="53" rx="6" ry="3.500" fill="#fffdf0" /></g>
            <rect x={x} y={floor - 12} width={w} height="12" fill="#5b2d2b" />
            <rect x={x} y={floor - 14} width={w} height="3" fill="#c77a45" />
            <g transform={`translate(${n & 2 ? 132 : 138} ${floor - 14})`}>{n & 4 ? first : second}</g>
            <path d={`M${x} ${y}H${x + 32}Q${x + 31} ${y + 62} ${x + 15} ${floor}H${x}ZM${x + w} ${y}H${x + w - 32}Q${x + w - 31} ${y + 62} ${x + w - 15} ${floor}H${x + w}Z`} fill={cloth} />
            <path d={`M${x + 9} ${y}Q${x + 10} ${y + 70} ${x + 5} ${floor}M${x + 21} ${y}Q${x + 21} ${y + 66} ${x + 10} ${floor}M${x + w - 9} ${y}Q${x + w - 10} ${y + 70} ${x + w - 5} ${floor}M${x + w - 21} ${y}Q${x + w - 21} ${y + 66} ${x + w - 10} ${floor}`} stroke="#2a1430" strokeOpacity=".35" strokeWidth="2.500" fill="none" />
          </>
        )}
        <rect x={x} y={y} width={w} height={h} fill="#0f1235" style={{ opacity: "calc(.05 - .05 * var(--like, 0) + .8 * var(--pass, 0))" }} />
        <path d={`M${x + w * 0.62} ${floor}L${x + w * 0.8} ${y}H${x + w * 0.87}L${x + w * 0.69} ${floor}Z`} fill="#fff" opacity=".09" />
      </g>

      {job ? (
        <>
          <path d="M126 50V144M226 50V144" stroke="#2a1d3a" strokeWidth="4" />
          <rect x={x} y={y} width={w} height={h} fill="none" stroke="#2a1d3a" strokeWidth="6" />
          <path d="M18 144H334V151H18Z" fill="#3b2a4c" />
          <rect x="-400" y="151" width="1152" height="17" fill="#22224a" />
          <ellipse cx="176" cy="157" rx="160" ry="15" fill={url("spill")} style={{ opacity: "calc(.75 + .25 * var(--like, 0) - .7 * var(--pass, 0))" }} />
          <path d="M14 36H338V54H14Z" fill="#0b0c24" opacity=".35" transform="translate(0 9)" />
          {Array.from({ length: 12 }, (_, i) => {
            const at = 14 + i * 27;
            return <path key={i} d={`M${at} 30H${at + 27}V56A13.500 8 0 0 1 ${at} 56Z`} fill={i % 2 ? stripe : awning} />;
          })}
          <path d="M14 30H338V40H14Z" fill="#0b0c24" opacity=".16" />
        </>
      ) : (
        <>
          <path d={`M176 ${y}V${floor}M${x} ${y + 44}H${x + w}`} stroke="#efe2cf" strokeWidth="4" />
          <rect x={x} y={y} width={w} height={h} fill="none" stroke="#efe2cf" strokeWidth="6" />
          <path d={`M${x - 10} ${floor + 2}H${x + w + 10}V${floor + 10}H${x - 10}Z`} fill="#d8c5ae" />
          <g transform={`translate(0 ${floor + 2})`}>
            <path d="M112-9H240V3H112Z" fill="#7a3b2c" />
            {Array.from({ length: 9 }, (_, i) => (
              <g key={i} transform={`translate(${120 + i * 14} -9)`}>
                <path d="M0 0Q-9-4-8-12Q0-10 0 0Q1-13 8-14Q10-5 0 0Z" fill={i % 2 ? "#2f6b4b" : "#3f8257"} />
                {(n >>> i) % 3 !== 0 && <circle cx={i % 2 ? 3 : -3} cy={-12 - (i % 3) * 2} r="3.600" fill={["#e8674a", "#f2b63c", "#e9a0a8"][(n >>> 4) % 3]} />}
              </g>
            ))}
          </g>
        </>
      )}
    </svg>
  );
}
