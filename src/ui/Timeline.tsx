import { RULES } from "../domain/rules";
import { isAbsent } from "../domain/substitutes";
import { fmtTime } from "../domain/time";
import type { Visit, World } from "../domain/types";

export type Selection = { kind: "visit"; id: string } | { kind: "cleaner"; id: string } | null;

const SPAN = RULES.dayEnd - RULES.dayStart;
const HOURS = Array.from({ length: SPAN / 60 + 1 }, (_, i) => RULES.dayStart / 60 + i);
const SERVICE_SHORT = { kotisiivous: "Koti", ikkunanpesu: "Ikkunat", muuttosiivous: "Muutto" } as const;

interface Props {
  world: World;
  date: string;
  selection: Selection;
  onSelect: (s: Selection) => void;
}

function Block({ v, world, selected, onClick }: { v: Visit; world: World; selected: boolean; onClick: () => void }) {
  const c = world.customers.find((x) => x.id === v.customerId)!;
  const left = ((v.start - RULES.dayStart) / SPAN) * 100;
  const width = (v.durationMin / SPAN) * 100;
  const tag =
    v.status === "avoin" ? "Ei siivoojaa" :
    v.needsCustomerConfirm ? "Vahvista asiakkaalta" :
    v.status === "tuurattu" ? "Tuuraus" :
    v.status === "siirretty" ? "Siirretty" : null;
  return (
    <button
      type="button"
      className={`block s-${v.service} st-${v.status}${v.needsCustomerConfirm ? " confirm" : ""}${selected ? " sel" : ""}`}
      style={{ left: `${left}%`, width: `${width}%` }}
      onClick={onClick}
      aria-label={`${c.name}, ${c.district}, klo ${fmtTime(v.start)}–${fmtTime(v.start + v.durationMin)}, ${v.service}${tag ? ", " + tag : ""}`}
    >
      <span className="b-name">{c.name}</span>
      <span className="b-meta">{fmtTime(v.start)}–{fmtTime(v.start + v.durationMin)} · {SERVICE_SHORT[v.service]}</span>
      {tag && <span className="b-tag">{tag}</span>}
    </button>
  );
}

export function Timeline({ world, date, selection, onSelect }: Props) {
  const day = world.visits.filter((v) => v.date === date);
  const open = day.filter((v) => v.cleanerId === null).sort((a, b) => a.start - b.start);
  const sel = (id: string) => selection?.kind === "visit" && selection.id === id;

  return (
    <div className="timeline" role="region" aria-label="Päivän käynnit">
      <div className="tl-inner">
        <div className="tl-row tl-head">
          <div className="tl-label" />
          <div className="tl-track">
            {HOURS.map((h) => (
              <span key={h} className="tick" style={{ left: `${((h * 60 - RULES.dayStart) / SPAN) * 100}%` }}>{h}</span>
            ))}
          </div>
        </div>

        {open.length > 0 && (
          <div className="tl-row open-row">
            <div className="tl-label"><span className="who">Avoimet</span><span className="sub">{open.length} ilman siivoojaa</span></div>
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
            <div key={c.id} className={`tl-row${absent ? " absent" : ""}`}>
              <div className="tl-label">
                <button type="button" className={`who-btn${active ? " sel" : ""}`} onClick={() => onSelect({ kind: "cleaner", id: c.id })}>
                  <span className="who">{c.name}</span>
                  <span className="sub">{absent ? "Sairas" : c.homeDistrict}</span>
                </button>
              </div>
              <div className="tl-track">
                {absent && <span className="absent-note">Poissa</span>}
                {mine.map((v) => <Block key={v.id} v={v} world={world} selected={sel(v.id)} onClick={() => onSelect({ kind: "visit", id: v.id })} />)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
