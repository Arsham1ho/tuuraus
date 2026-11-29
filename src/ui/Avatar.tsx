import { createAvatar } from "@dicebear/core";
import * as notionists from "@dicebear/notionists";

/**
 * Hand-drawn portraits ("Notionists" by Zoish, CC0 1.0), generated in the browser
 * from the person's name, so the same name always gets the same face and nothing
 * is fetched from the network. The people are made up.
 */
const cache = new Map<string, string>();
const BG = ["e8eefc", "e6f4f1", "f1ebfa", "fdf0e4", "eef5e2", "fbeaea"];

function uri(seed: string): string {
  let u = cache.get(seed);
  if (!u) {
    const bg = BG[[...seed].reduce((a, ch) => a + ch.charCodeAt(0), 0) % BG.length];
    u = createAvatar(notionists, { seed, backgroundColor: [bg], scale: 110 }).toDataUri();
    cache.set(seed, u);
  }
  return u;
}

export function Avatar({ name, size = 32, muted = false, home = false }: { name: string; size?: number; muted?: boolean; home?: boolean }) {
  return (
    <img className={`avatar${muted ? " muted" : ""}`} src={uri((home ? "home-" : "") + name)} width={size} height={size} alt="" aria-hidden="true" draggable={false} />
  );
}

/** A few overlapping faces, e.g. everyone who covered for an absent colleague. */
export function AvatarStack({ names, size = 34 }: { names: string[]; size?: number }) {
  return (
    <span className="avatar-stack" aria-hidden="true">
      {names.map((n) => <Avatar key={n} name={n} size={size} />)}
    </span>
  );
}
