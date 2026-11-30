import { useLayoutEffect, useRef } from "react";
import { RULES } from "../domain/rules.js";
import { isAbsent } from "../domain/substitutes.js";
import type { Visit, World } from "../domain/types.js";
import { useT, type T } from "../i18n.js";
import { Avatar } from "./Avatar.js";
import { Icon, type IconName } from "./Icon.js";

export type Selection = { kind: "visit"; id: string } | { kind: "cleaner"; id: string } | null;

/** Where a candidate substitute would place the open visit, drawn as a dashed outline. */
export interface Preview {
  cleanerId: string;
  start: number;
  durationMin: number;
  label: string;
}

const SPAN = RULES.dayEnd - RULES.dayStart;
const HOURS = Array.from({ length: SPAN / 60 + 1 }, (_, i) => RULES.dayStart / 60 + i);

interface Props {
  world: World;
  date: string;
  selection: Selection;
  onSelect: (s: Selection) => void;
  preview?: Preview | null;
}

/** Services are told apart by shape, not colour. */
const SVC_ICON: Record<Visit["service"], IconName> = { kotisiivous: "home", ikkunanpesu: "window", muuttosiivous: "box" };

/** Status as a small corner badge: the card shows it as a shape, the label goes to the tooltip and screen readers. */
function badgeOf(v: Visit): { icon: IconName; tone: string } | null {
  if (v.status === "avoin") return { icon: "alertCircle", tone: "bad" };
  if (v.needsCustomerConfirm) return { icon: "clock", tone: "warn" };
  if (v.fixFor) return { icon: "wrench", tone: "ink" };
  if (v.status === "tuurattu") return { icon: "swap", tone: "ink" };
  if (v.status === "siirretty") return { icon: "calendarClock", tone: "ink" };
  return null;
}

function statusLabel(v: Visit, t: T): string | null {
  if (v.status === "avoin") return t.noCleaner;
  if (v.fixFor) return t.fixShort;
  if (v.needsCustomerConfirm) return t.confirmShort;
  if (v.status === "tuurattu") return t.substitute;
  if (v.status === "siirretty") return t.moved;
  return null;
}

/** First name always, last name only where there is room (hidden on phones by CSS). */
export function Name({ full }: { full: string }) {
  const [first, ...rest] = full.split(" ");
  return <><span className="fn">{first}</span>{rest.length > 0 && <span className="ln"> {rest.join(" ")}</span>}</>;
}

/**
 * Remembers where every visit block was and, when one moves (for example from
 * the open row to a substitute's row), slides it from the old place to the new.
 * Positions are measured relative to the timeline, so page scrolling is ignored.
 */
function useSlideAnimation(date: string) {
  const els = useRef(new Map<string, HTMLElement>());
  const prev = useRef(new Map<string, DOMRect>());
  const root = useRef<HTMLDivElement>(null);
  const lastDate = useRef(date);

  useLayoutEffect(() => {
    const base = root.current?.getBoundingClientRect();
    if (!base) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const sameDay = lastDate.current === date;
    const next = new Map<string, DOMRect>();
    els.current.forEach((el, id) => {
      const r = el.getBoundingClientRect();
      const rel = new DOMRect(r.left - base.left, r.top - base.top, r.width, r.height);
      next.set(id, rel);
      const old = prev.current.get(id);
      if (reduce || !sameDay) return;
      if (old && (Math.abs(old.x - rel.x) > 1 || Math.abs(old.y - rel.y) > 1)) {
        el.animate(
          [{ transform: `translate(${old.x - rel.x}px, ${old.y - rel.y}px)` }, { transform: "none" }],
          { duration: 420, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)" },
        );
      } else if (!old && prev.current.size > 0) {
        el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220, easing: "ease-out" });
      }
    });
    prev.current = next;
    lastDate.current = date;
  });

  const bind = (id: string) => (el: HTMLElement | null) => {
    if (el) els.current.set(id, el);
    else els.current.delete(id);
  };
  return { root, bind };
}

export function Timeline({ world, date, selection, onSelect, preview }: Props) {
  const t = useT();
  const { root, bind } = useSlideAnimation(date);
  const day = world.visits.filter((v) => v.date === date);
  const open = day.filter((v) => v.cleanerId === null).sort((a, b) => a.start - b.start);
  const pct = (min: number) => `${((min - RULES.dayStart) / SPAN) * 100}%`;

  const block = (v: Visit) => {
    const c = world.customers.find((x) => x.id === v.customerId)!;
    const st = statusLabel(v, t);
    const selected = selection?.kind === "visit" && selection.id === v.id;
    const badge = badgeOf(v);
    return (
      <button
        title={`${c.name} · ${c.district} · ${t.service(v.service)}${st ? ` · ${st}` : ""}`}
        key={v.id}
        ref={bind(v.id)}
        type="button"
        className={`block s-${v.service} st-${v.status}${v.needsCustomerConfirm ? " confirm" : ""}`}
        style={{ left: pct(v.start), width: `${(v.durationMin / SPAN) * 100}%` }}
        onClick={() => onSelect({ kind: "visit", id: v.id })}
        aria-pressed={selected}
      >
        <span className="b-top">
          <span className="b-svc" aria-hidden="true"><Icon name={SVC_ICON[v.service]} size={13} /></span>
          <span className="b-name">{c.name}</span>
          {badge && <span className={`b-badge ${badge.tone}`} aria-hidden="true"><Icon name={badge.icon} size={11} /></span>}
        </span>
        <span className="b-meta">{t.time(v.start)}–{t.time(v.start + v.durationMin)}</span>
        <span className="sr-only">, {st ? st + ", " : ""}{c.district}, {t.service(v.service)}</span>
      </button>
    );
  };

  return (
    <div className="timeline" role="region" aria-label={t.dayVisits} tabIndex={0}>
      <div className="tl-inner" ref={root}>
        <div className="tl-row tl-head" aria-hidden="true">
          <div className="tl-label" />
          <div className="tl-track">
            {HOURS.map((h) => <span key={h} className="tick" style={{ left: pct(h * 60) }}>{h}</span>)}
          </div>
        </div>

        {open.length > 0 && (
          <div className="tl-row open-row">
            <div className="tl-label">
              <span className="who-text"><span className="who">{t.open}</span><span className="sub">{t.openSub(open.length)}</span></span>
            </div>
            <div className="tl-track">{open.map(block)}</div>
          </div>
        )}

        {world.cleaners.map((c) => {
          const absent = isAbsent(world, c.id, date);
          const active = selection?.kind === "cleaner" && selection.id === c.id;
          const ghost = preview && preview.cleanerId === c.id ? preview : null;
          return (
            <div key={c.id} className={`tl-row${absent ? " absent" : ""}${ghost ? " previewing" : ""}`}>
              <div className="tl-label">
                <button type="button" className="who-btn" onClick={() => onSelect({ kind: "cleaner", id: c.id })} aria-pressed={active}>
                  <Avatar name={c.name} size={34} muted={absent} photo={c.photo} />
                  <span className="who-text">
                    <span className="who"><Name full={c.name} /></span>
                    <span className="sub">{absent ? <span className="sick">{world.absences.find((a) => a.cleanerId === c.id && date >= a.from && date <= a.to)?.reason === "loma" ? t.onHoliday : t.sick}</span> : c.homeDistrict}</span>
                  </span>
                </button>
              </div>
              <div className="tl-track">
                {absent && <span className="absent-fill" />}
                {day.filter((v) => v.cleanerId === c.id).map(block)}
                {ghost && (
                  <div key={`ghost-${ghost.start}`} className="tl-ghost" aria-hidden="true"
                    style={{ left: pct(ghost.start), width: `${(ghost.durationMin / SPAN) * 100}%` }}>
                    <span className="b-name">{ghost.label}</span>
                    <span className="b-meta">{t.time(ghost.start)}–{t.time(ghost.start + ghost.durationMin)}</span>
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
