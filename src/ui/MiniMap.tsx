import { DISTRICTS } from "../data/seed.js";
import type { Candidate } from "../domain/substitutes.js";
import type { Point } from "../domain/types.js";
import { useT } from "../i18n.js";

const W = 360;
const H = 180;
const PAD = 22;

/**
 * A small schematic map drawn from the demo coordinates only. No map service,
 * so no data leaves the browser. Shows where each top substitute drives from.
 */
export function MiniMap({ customer, district, candidates }: { customer: Point; district: string; candidates: Candidate[] }) {
  const t = useT();
  // Zoom to the customer and the substitutes, with a margin and a minimum size.
  const pts = [customer, ...candidates.map((c) => c.from)];
  const lats = pts.map((p) => p.lat), lngs = pts.map((p) => p.lng);
  const cLat = (Math.min(...lats) + Math.max(...lats)) / 2, cLng = (Math.min(...lngs) + Math.max(...lngs)) / 2;
  const halfLat = Math.max(0.02, ((Math.max(...lats) - Math.min(...lats)) / 2) * 1.35);
  const halfLng = Math.max(0.045, ((Math.max(...lngs) - Math.min(...lngs)) / 2) * 1.35);
  const minLat = cLat - halfLat, maxLat = cLat + halfLat, minLng = cLng - halfLng, maxLng = cLng + halfLng;
  const inView = (p: Point) => p.lat > minLat && p.lat < maxLat && p.lng > minLng && p.lng < maxLng;
  const kx = Math.cos((60.2 * Math.PI) / 180); // longitude shrinks this far north
  const s = Math.min((W - PAD * 2) / ((maxLng - minLng) * kx), (H - PAD * 2) / (maxLat - minLat));
  const offX = (W - (maxLng - minLng) * kx * s) / 2;
  const offY = (H - (maxLat - minLat) * s) / 2;
  const xy = (p: Point) => [offX + (p.lng - minLng) * kx * s, offY + (maxLat - p.lat) * s] as const;
  const [cx, cy] = xy(customer);
  const markers = [[cx, cy], ...candidates.map((c) => xy(c.from))];
  const clear = (x: number, y: number) => markers.every(([mx, my]) => Math.hypot(mx - x, my - y) > 28);

  return (
    <figure className="minimap">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.mapAria(district)}>
        {Object.entries(DISTRICTS).filter(([, p]) => inView(p)).map(([name, p]) => {
          const [x, y] = xy(p);
          return clear(x, y) ? <text key={name} x={x} y={y} className="mm-district">{name}</text> : null;
        })}
        {candidates.map((c, i) => {
          const [x, y] = xy(c.from);
          const right = x < W - 120;
          return (
            <g key={c.cleaner.id} className={i === 0 ? "mm-cand top" : "mm-cand"}>
              <line x1={x} y1={y} x2={cx} y2={cy} />
              <circle cx={x} cy={y} r="4" />
              <text x={right ? x + 9 : x - 9} y={y + 4} textAnchor={right ? "start" : "end"}>
                {c.cleaner.name.split(" ")[0]} · {t.hrs(c.km)} km
              </text>
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r="6" className="mm-home" />
        <text x={cx} y={cy + 20} className="mm-home-label" textAnchor="middle">{district}</text>
      </svg>
    </figure>
  );
}
