import { RULES } from "../domain/rules";
import { isAbsent } from "../domain/substitutes";
import type { Visit, World } from "../domain/types";
import { useT, type T } from "../i18n";
import { Avatar, Icon } from "./Icon";

export type Selection = { kind: "visit"; id: string } | { kind: "cleaner"; id: string } | null;

const SPAN = RULES.dayEnd - RULES.dayStart;
const HOURS = Array.from({ length: SPAN / 60 + 1 }, (_, i) => RULES.dayStart / 60 + i);

interface Props {
  world: World;
  date: string;
  selection: Selection;
  onSelect: (s: Selection) => void;
}

function statusOf(v: Visit, t: T): { label: string; icon: "alert" | "clock" | "user" | "calendar"; tone: string } | null {
  if (v.status === "avoin") return { label: t.noCleaner, icon: "alert", tone: "bad" };
  if (v.needsCustomerConfirm) return { label: t.confirmShort, icon: "clock", tone: "warn" };
  if (v.status === "tuurattu") return { label: t.substitute, icon: "user", tone: "accent" };
  if (v.status === "siirretty") return { label: t.moved, icon: "calendar", tone: "accent" };
  return null;
}

function Block({ v, world, selected, onClick }: { v: Visit; world: World; selected: boolean; onClick: () => void }) {
  const t = useT();
  const c = world.customers.find((x) => x.id === v.customerId)!;
  const left = ((v.start - RULES.dayStart) / SPAN) * 100;
  const width = (v.durationMin / SPAN) * 100;
  const st = statusOf(v, t);
  return (
    <button
      type="button"
      className={`block s-${v.service} st-${v.status}${v.needsCustomerConfirm ? " confirm" : ""}${selected ? " sel" : ""}`}
      style={{ left: `${left}%`, width: `${width}%` }}
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${c.name}, ${c.district}, ${t.at} ${t.time(v.start)}–${t.time(v.start + v.durationMin)}, ${t.service(v.service)}${st ? ", " + st.label : ""}`}
    >
      <span className="b-top">
        <span className="b-name">{c.name}</span>
        {st && <span className={`b-state t-${st.tone}`}><Icon name={st.icon} size={12} /></span>}
      </span>
      <span className="b-meta">{t.time(v.start)}–{t.time(v.start + v.durationMin)}</span>
      <span className="b-meta b-sub">{st ? st.label : c.district}</span>
    </button>
  );
}

export function Timeline({ world, date, selection, onSelect }: Props) {
  const t = useT();
  const day = world.visits.filter((v) => v.date === date);
  const open = day.filter((v) => v.cleanerId === null).sort((a, b) => a.start - b.start);
  const sel = (id: string) => selection?.kind === "visit" && selection.id === id;
  const pct = (min: number) => `${((min - RULES.dayStart) / SPAN) * 100}%`;

  return (
    <div className="timeline" role="region" aria-label={t.dayVisits} tabIndex={0}>
      <div className="tl-inner">
        <div className="tl-row tl-head" aria-hidden="true">
          <div className="tl-label"><span className="tl-colhead">{t.cleaner}</span></div>
          <div className="tl-track">
            {HOURS.map((h) => <span key={h} className="tick" style={{ left: pct(h * 60) }}>{h}</span>)}
          </div>
        </div>

        {open.length > 0 && (
          <div className="tl-row open-row">
            <div className="tl-label">
              <span className="open-badge"><Icon name="alert" size={15} /></span>
              <span className="who-text"><span className="who">{t.open}</span><span className="sub">{t.openSub(open.length)}</span></span>
            </div>
            <div className="tl-track">
              {open.map((v) => <Block key={v.id} v={v} world={world} selected={sel(v.id)} onClick={() => onSelect({ kind: "visit", id: v.id })} />)}
            </div>
          </div>
        )}

        {world.cleaners.map((c) => {
          const absent = isAbsent(world, c.id, date);
          const mine = day.filter((v) => v.cleanerId === c.id);
          const active = selection?.kind === "cleaner" && selection.id === c.id;
          return (
            <div key={c.id} className={`tl-row${absent ? " absent" : ""}${active ? " active" : ""}`}>
              <div className="tl-label">
                <button type="button" className="who-btn" onClick={() => onSelect({ kind: "cleaner", id: c.id })} aria-pressed={active}>
                  <Avatar id={c.id} name={c.name} size={30} muted={absent} />
                  <span className="who-text">
                    <span className="who">{c.name}</span>
                    <span className="sub">{absent ? <span className="sick"><Icon name="thermometer" size={12} />{t.sick}</span> : c.homeDistrict}</span>
                  </span>
                </button>
              </div>
              <div className="tl-track">
                {absent && <span className="absent-fill" />}
                {mine.map((v) => <Block key={v.id} v={v} world={world} selected={sel(v.id)} onClick={() => onSelect({ kind: "visit", id: v.id })} />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
