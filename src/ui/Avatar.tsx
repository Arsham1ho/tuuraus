/**
 * Portraits of the made-up cleaners, keyed by first name (the customer page only knows the first name).
 * Photos: randomuser.me, picked from UI Faces' set of people who agreed to appear in mock-ups.
 */
const PORTRAITS: Record<string, string> = {
  Mikko: "/people/mikko.jpg", Satu: "/people/satu.jpg", Kaisa: "/people/kaisa.jpg", Tero: "/people/tero.jpg",
  Hanna: "/people/hanna.jpg", Riikka: "/people/riikka.jpg", Jussi: "/people/jussi.jpg", Marjut: "/people/marjut.jpg",
};

/**
 * Image slot for a person or a home. People get their portrait; homes get a drawing
 * picked from the name (in greys), so the same home looks the same on every screen.
 */
export function Avatar({ name, size = 32, muted = false, home = false, photo }: {
  name: string;
  size?: number;
  muted?: boolean;
  home?: boolean;
  photo?: string;
}) {
  const cls = `avatar${home ? " home" : ""}${muted ? " muted" : ""}`;
  const src = photo ?? (home ? undefined : PORTRAITS[name.split(" ")[0]]);
  if (src) return <img className={cls} src={src} width={size} height={size} alt="" loading="lazy" decoding="async" />;
  const known = name.trim() && name !== "?";
  return (
    <span className={`${cls}${known ? " art" : " ph"}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width="100%" height="100%">
        {!known ? <Unknown /> : home ? <Home seed={hash(name)} /> : <Face seed={hash(name.split(" ")[0])} name={name} />}
      </svg>
    </span>
  );
}

/** A few overlapping slots, e.g. everyone who covered for an absent colleague. */
export function AvatarStack({ names, size = 34 }: { names: string[]; size?: number }) {
  return (
    <span className="avatar-stack" aria-hidden="true">
      {names.map((n) => <Avatar key={n} name={n} size={size} />)}
    </span>
  );
}

/* ---------- drawing ---------- */

/** Small stable hash (FNV-1a), so a name always picks the same parts. */
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
const pick = <T,>(xs: readonly T[], seed: number, salt: number): T => xs[(((seed >>> (salt * 3)) ^ (seed >>> 17)) >>> 0) % xs.length];

const BG = ["#ececee", "#e4e4e7", "#efefef", "#e0e0e3", "#e8e8ea"] as const;
const SKIN = ["#f6d3b8", "#eebd98", "#d9a077", "#b97a52", "#8d5a3b"] as const;
const HAIR = ["#2b211c", "#4a3123", "#7a4b2a", "#b5793e", "#d9b26f", "#9a9a9a", "#a0462c"] as const;
const SHIRT = ["#3b74e6", "#0f9488", "#8656c9", "#e0663b", "#2f3a4f", "#c9455d"] as const;

// Finnish first names: most women's names end in -a/-ä, plus a few common exceptions.
const FEMALE_EXTRA = new Set(["Satu", "Marjut", "Aino", "Heli", "Kirsi", "Tuuli", "Elina", "Sini", "Outi", "Leena", "Eeva", "Mari", "Sari", "Johanna"]);
const isFemale = (first: string) => FEMALE_EXTRA.has(first) || (/[aä]$/i.test(first) && !["Mikka", "Jukka", "Pekka", "Jarkka", "Sakka"].includes(first));

function Face({ seed, name }: { seed: number; name: string }) {
  const female = isFemale(name.split(" ")[0]);
  const skin = pick(SKIN, seed, 1);
  const hair = pick(HAIR, seed, 2);
  const shirt = pick(SHIRT, seed, 3);
  const style = female ? pick(["long", "bob", "bun"] as const, seed, 4) : pick(["short", "side", "buzz", "curly"] as const, seed, 4);
  const glasses = seed % 5 === 0;
  const beard = !female && seed % 4 === 1;
  return (
    <>
      <rect width="40" height="40" fill={pick(BG, seed, 0)} />
      {style === "long" && <path d="M10.5 18c0-7 4-11 9.5-11s9.5 4 9.5 11v12h-19z" fill={hair} />}
      {style === "bun" && <circle cx="20" cy="7" r="4" fill={hair} />}
      <path d="M6 41c1-8 6.5-11.5 14-11.5S33 33 34 41z" fill={shirt} />
      <path d="M16.5 25h7v5.5c-1 1.6-6 1.6-7 0z" fill={skin} />
      <ellipse cx="20" cy="18.5" rx="7.2" ry="8" fill={skin} />
      {style === "short" && <path d="M12.6 17.5c-.6-6 2.8-9.3 7.4-9.3s8 3.3 7.4 9.3c-.6-3-2.6-4.6-7.4-4.6s-6.8 1.6-7.4 4.6z" fill={hair} />}
      {style === "side" && <path d="M12.6 18c-.8-6.5 3-9.8 7.6-9.8 4.4 0 7.8 3 7.2 9.3-1.6-2.8-5.6-3.8-10.4-4.6-1.6 1.4-3 3-4.4 5.1z" fill={hair} />}
      {style === "buzz" && <path d="M12.9 16c.5-4.8 3.4-7.2 7.1-7.2s6.6 2.4 7.1 7.2c-2-1.6-4.4-2.3-7.1-2.3s-5.1.7-7.1 2.3z" fill={hair} />}
      {style === "curly" && <g fill={hair}><circle cx="14.5" cy="12.5" r="3.2" /><circle cx="19" cy="10" r="3.4" /><circle cx="24" cy="10.5" r="3.3" /><circle cx="27" cy="14" r="2.8" /><circle cx="13" cy="16" r="2.4" /></g>}
      {(style === "long" || style === "bob" || style === "bun") && <path d="M12.4 19c-.6-7 3-10.5 7.6-10.5s8.2 3.5 7.6 10.5c-1.4-3.6-4.4-5.6-9.6-5.8-2.4 1.6-4.4 3.4-5.6 5.8z" fill={hair} />}
      {style === "bob" && <path d="M12.4 19c-.4 3 0 6 .8 7.6h2.2l-.6-8zM27.6 19c.4 3 0 6-.8 7.6h-2.2l.6-8z" fill={hair} />}
      {beard && <path d="M13.4 20.5c.4 5 3 7.4 6.6 7.4s6.2-2.4 6.6-7.4c-1.2 2.4-3.4 3-6.6 3s-5.4-.6-6.6-3z" fill={hair} opacity=".9" />}
      <circle cx="17.2" cy="18.8" r=".95" fill="#2b211c" />
      <circle cx="22.8" cy="18.8" r=".95" fill="#2b211c" />
      <path d="M17.8 22.6c1.3 1 3.1 1 4.4 0" stroke="#2b211c" strokeWidth=".9" strokeLinecap="round" fill="none" opacity=".7" />
      {glasses && <g stroke="#2b211c" strokeWidth=".8" fill="none"><circle cx="17.2" cy="18.8" r="2.4" /><circle cx="22.8" cy="18.8" r="2.4" /><path d="M19.6 18.8h.8" /></g>}
    </>
  );
}

const WALL = ["#ffffff", "#f1f1f2", "#e6e6e8", "#d9d9dc", "#f7f7f7"] as const;
const WOOD = ["#2a2a2e", "#4a4a50", "#6c6c73", "#1b1b1f", "#8d8d94"] as const;

/** Three Finnish home types: apartment block, row house, wooden house. */
function Home({ seed }: { seed: number }) {
  const bg = pick(BG, seed, 0);
  const kind = seed % 3;
  if (kind === 0) {
    const wall = pick(WALL, seed, 1);
    return (
      <>
        <rect width="40" height="40" fill={bg} />
        <rect x="11" y="8" width="18" height="27" rx="1.2" fill={wall} stroke="#00000014" />
        <rect x="10" y="7" width="20" height="2" rx="1" fill="#2f3a4f" opacity=".6" />
        <g fill="#8d8d94" opacity=".85">
          {[12, 18, 24].map((y) => [14, 21.5].map((x) => <rect key={`${x}-${y}`} x={x} y={y} width="4.5" height="3.6" rx=".5" />))}
        </g>
        <rect x="18" y="30" width="4" height="5" fill="#2f3a4f" opacity=".7" />
        <rect x="4" y="35" width="32" height="5" fill="#c8c8cc" />
      </>
    );
  }
  if (kind === 1) {
    const wood = pick(WOOD, seed, 2);
    return (
      <>
        <rect width="40" height="40" fill={bg} />
        <path d="M4 21 12 14l8 7 8-7 8 7v14H4z" fill={wood} />
        <path d="M3 21.5 12 13.5l8 7 8-7 9 8" stroke="#2f3a4f" strokeWidth="1.6" fill="none" strokeLinejoin="round" opacity=".7" />
        <g fill="#fff" opacity=".9"><rect x="7" y="24" width="3.6" height="3.6" rx=".4" /><rect x="23" y="24" width="3.6" height="3.6" rx=".4" /></g>
        <g fill="#2f3a4f" opacity=".7"><rect x="13.4" y="26" width="3.2" height="9" /><rect x="29.4" y="26" width="3.2" height="9" /></g>
        <rect x="0" y="35" width="40" height="5" fill="#c8c8cc" />
      </>
    );
  }
  const wood = pick(WOOD, seed, 3);
  return (
    <>
      <rect width="40" height="40" fill={bg} />
      <rect x="25" y="9" width="3" height="6" fill="#2f3a4f" opacity=".6" />
      <path d="M8 20h24v15H8z" fill={wood} />
      <path d="M6 21 20 9l14 12" fill="#2f3a4f" opacity=".75" />
      <path d="M8 20 20 10.5 32 20z" fill={wood} />
      <g fill="#fff"><rect x="11" y="23" width="5" height="5" rx=".4" /><rect x="24" y="23" width="5" height="5" rx=".4" /></g>
      <g stroke="#fff" strokeWidth="1.1"><path d="M11 25.5h5M13.5 23v5M24 25.5h5M26.5 23v5" stroke={wood} /></g>
      <rect x="18" y="27" width="4" height="8" fill="#2f3a4f" opacity=".75" />
      <rect x="0" y="35" width="40" height="5" fill="#c8c8cc" />
    </>
  );
}

function Unknown() {
  return (
    <g fill="var(--ph-fg)">
      <circle cx="20" cy="16" r="6.5" />
      <path d="M8 36c1.5-7 6.3-10.5 12-10.5S30.5 29 32 36z" />
    </g>
  );
}
