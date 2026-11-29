import { DISTRICTS } from "../data/seed";
import type { Candidate } from "../domain/substitutes";
import type { Point } from "../domain/types";
import { useT } from "../i18n";

const W = 360;
const H = 190;
const PAD = 18;
const HUES = [210, 152, 28, 268, 340, 190, 95, 0];

/**
 * A small schematic map drawn from the demo coordinates only. No map service,
 * so no data leaves the browser. Shows where each top substitute drives from.
 */
export function MiniMap({ customer, district, candidates }: { customer: Point; district: string; candidates: Candidate[] }) {
  const t = useT();
  // Zoom to the customer and the substitutes, with a margin and a minimum size so it never zooms in too far.
  const pts = [customer, ...candidates.map((c) => c.from)];
  const cLat = (Math.min(...pts.map((p) => p.lat)) + Math.max(...pts.map((p) => p.lat))) / 2;
  const cLng = (Math.min(...pts.map((p) => p.lng)) + Math.max(...pts.map((p) => p.lng))) / 2;
  const halfLat = Math.max(0.02, (Math.max(...pts.map((p) => p.lat)) - Math.min(...pts.map((p) => p.lat))) / 2 * 1.35);
  const halfLng = Math.max(0.045, (Math.max(...pts.map((p) => p.lng)) - Math.min(...pts.map((p) => p.lng))) / 2 * 1.35);
  const minLat = cLat - halfLat, maxLat = cLat + halfLat, minLng = cLng - halfLng, maxLng = cLng + halfLng;
  const inView = (p: Point) => p.lat > minLat && p.lat < maxLat && p.lng > minLng && p.lng < maxLng;
  const kx = Math.cos((60.2 * Math.PI) / 180); // longitude shrinks this far north
  const sx = (W - PAD * 2) / ((maxLng - minLng) * kx);
  const sy = (H - PAD * 2) / (maxLat - minLat);
  const s = Math.min(sx, sy);
  const offX = (W - (maxLng - minLng) * kx * s) / 2;
  const offY = (H - (maxLat - minLat) * s) / 2;
  const xy = (p: Point) => [offX + (p.lng - minLng) * kx * s, offY + (maxLat - p.lat) * s] as const;
  const [cx, cy] = xy(customer);
  const markers = [[cx, cy], ...candidates.map((c) => xy(c.from))];
  const clear = (x: number, y: number) => markers.every(([mx, my]) => Math.hypot(mx - x, my - y) > 26);

  return (
    <figure className="minimap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.mapAria(district)}>
        <rect x="0" y="0" width={W} height={H} rx="10" className="mm-bg" />
        {Object.entries(DISTRICTS).filter(([, p]) => inView(p)).map(([name, p]) => {
          const [x, y] = xy(p);
          return (
            <g key={name} className="mm-district">
              <circle cx={x} cy={y} r="2" />
              {clear(x, y) && <text x={x + 4} y={y - 3}>{name}</text>}
            </g>
          );
        })}
        {candidates.map((c, i) => {
          const [x, y] = xy(c.from);
          const hue = HUES[(Number(c.cleaner.id.replace(/\D/g, "")) || 0) % HUES.length];
          const right = x < W - 110;
          const label = `${c.cleaner.name.split(" ")[0]} · ${t.hrs(c.km)} km`;
          return (
            <g key={c.cleaner.id} className={i === 0 ? "mm-cand top" : "mm-cand"}>
              <line x1={x} y1={y} x2={cx} y2={cy} />
              <text x={right ? x + 15 : x - 15} y={y + 4} className="mm-label" textAnchor={right ? "start" : "end"}>{label}</text>
              <circle cx={x} cy={y} r="11" style={{ fill: `hsl(${hue} 70% 94%)`, stroke: `hsl(${hue} 45% 45%)` }} />
              <text x={x} y={y + 3.5} className="mm-ini" style={{ fill: `hsl(${hue} 45% 30%)` }}>
                {c.cleaner.name.split(" ").map((p) => p[0]).join("")}
              </text>
            </g>
          );
        })}
        <g className="mm-home">
          <circle cx={cx} cy={cy} r="13" />
          <path d={`M${cx - 6} ${cy + 1} L${cx} ${cy - 5} L${cx + 6} ${cy + 1} M${cx - 4} ${cy} V${cy + 5} H${cx + 4} V${cy}`} />
        </g>
      </svg>
      <figcaption>{t.mapCaption}</figcaption>
    </figure>
  );
}
