/** One small stroke icon set (24px grid, 1.75 stroke), drawn after the Lucide style. */
const P: Record<string, string> = {
  check: "M20 6 9 17l-5-5",
  alert: "M12 9v4M12 17h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  clock: "M12 7v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  car: "M5 17h14M5 17a2 2 0 1 0 4 0M15 17a2 2 0 1 0 4 0M3 17v-5l2-5h14l2 5v5M3 12h18",
  home: "M3 10.5 12 3l9 7.5M5 9v11h14V9M10 20v-6h4v6",
  key: "M15.5 7.5 19 4M21 2l-2 2 3 3-3 3-3-3M10.5 13.5a4.5 4.5 0 1 1-6.4 6.4 4.5 4.5 0 0 1 6.4-6.4Zm0 0L15.5 8.5",
  paw: "M11 7.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM17 7.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM7 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM21 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM8 18c0-2.5 1.8-5 4-5s4 2.5 4 5c0 1.7-1.3 2.5-2.5 2.5-.8 0-1-.5-1.5-.5s-.7.5-1.5.5C9.3 20.5 8 19.7 8 18Z",
  user: "M19 21a7 7 0 0 0-14 0M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  calendar: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z",
  left: "m15 18-6-6 6-6",
  right: "m9 18 6-6-6-6",
  reset: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  message: "M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z",
  list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
  x: "M18 6 6 18M6 6l12 12",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  send: "m22 2-7 20-4-9-9-4ZM22 2 11 13",
  package: "M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8",
  info: "M12 16v-4M12 8h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
  thermometer: "M14 14.8V4a2 2 0 1 0-4 0v10.8a4 4 0 1 0 4 0Z",
  undo: "M9 14 4 9l5-5M4 9h11a5 5 0 0 1 0 10h-3",
};

export function Icon({ name, size = 16, className = "" }: { name: keyof typeof P; size?: number; className?: string }) {
  return (
    <svg className={`icon ${className}`} width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name]} />
    </svg>
  );
}

const HUES = [210, 152, 28, 268, 340, 190, 95, 0];

/** Initials in a soft circle; the colour is stable per person. */
export function Avatar({ id, name, size = 32, muted = false }: { id: string; name: string; size?: number; muted?: boolean }) {
  const n = Number(id.replace(/\D/g, "")) || 0;
  const hue = HUES[n % HUES.length];
  const initials = name.split(" ").map((p) => p[0]).slice(0, 2).join("");
  return (
    <span className={`avatar${muted ? " muted" : ""}`} aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38, ["--h" as string]: hue }}>
      {initials}
    </span>
  );
}
