/**
 * Image slot for a person or a home. Shows the photo when there is one;
 * otherwise a neutral placeholder (head-and-shoulders or a house outline),
 * like an empty profile picture in a real system.
 */
export function Avatar({ name, size = 32, muted = false, home = false, photo }: {
  name: string;
  size?: number;
  muted?: boolean;
  home?: boolean;
  photo?: string;
}) {
  const cls = `avatar${home ? " home" : ""}${muted ? " muted" : ""}`;
  if (photo) return <img className={cls} src={photo} width={size} height={size} alt={name} />;
  return (
    <span className={`${cls} ph`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 40 40" width="100%" height="100%">
        {home ? (
          <path d="M11 19.5 20 12l9 7.5V29a1 1 0 0 1-1 1h-5v-6h-6v6h-5a1 1 0 0 1-1-1z" />
        ) : (
          <>
            <circle cx="20" cy="16" r="6.5" />
            <path d="M8 36c1.5-7 6.3-10.5 12-10.5S30.5 29 32 36z" />
          </>
        )}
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
