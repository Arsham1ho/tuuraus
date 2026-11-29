import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

export interface SegmentOption<V extends string> {
  value: V;
  label: ReactNode;
  tone?: "warn" | "bad";
}

/**
 * Segmented control with a sliding bright pill, same pattern as PrettyGit.
 * Arrow keys move between options; only the active option is in the tab order.
 */
export function Segmented<V extends string>({ options, value, onChange, ariaLabel, className = "" }: {
  options: SegmentOption<V>[];
  value: V;
  onChange: (v: V) => void;
  ariaLabel: string;
  className?: string;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [thumb, setThumb] = useState<{ left: number; width: number } | null>(null);

  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => {
      const active = el.querySelector<HTMLElement>('[data-active="true"]');
      if (active) setThumb({ left: active.offsetLeft, width: active.offsetWidth });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [value, options]);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const i = options.findIndex((o) => o.value === value);
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = options[(i + step + options.length) % options.length];
    onChange(next.value);
    requestAnimationFrame(() => track.current?.querySelector<HTMLElement>('[data-active="true"]')?.focus());
  };

  return (
    <div ref={track} role="tablist" aria-label={ariaLabel} className={`seg ${className}`} onKeyDown={onKeyDown}>
      {thumb && <span className="seg-thumb" aria-hidden="true" style={{ left: thumb.left, width: thumb.width }} />}
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button key={o.value} type="button" role="tab" aria-selected={active} tabIndex={active ? 0 : -1}
            data-active={active} className={o.tone && active ? `t-${o.tone}` : ""} onClick={() => onChange(o.value)}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
