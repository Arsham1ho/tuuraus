import { dayVisits, isAbsent, weekHours } from "../domain/substitutes";
import { fmtDate, fmtHours, fmtTime, nextWorkingDay } from "../domain/time";
import type { Cleaner, World } from "../domain/types";
import type { Action } from "../state/store";

const SKILL = { kotisiivous: "kotisiivous", ikkunanpesu: "ikkunanpesu", muuttosiivous: "muuttosiivous" } as const;

interface Props {
  world: World;
  cleaner: Cleaner;
  date: string;
  dispatch: (a: Action) => void;
  onOpenVisit: (id: string) => void;
}

export function CleanerPanel({ world, cleaner, date, dispatch, onOpenVisit }: Props) {
  const absent = isAbsent(world, cleaner.id, date);
  const visits = dayVisits(world, cleaner.id, date);
  const hours = weekHours(world, cleaner.id, date);
  const tomorrow = nextWorkingDay(date);

  return (
    <div className="panel">
      <p className="eyebrow">Siivooja{absent ? " · Sairas" : ""}</p>
      <h2>{cleaner.name}</h2>
      <dl className="facts">
        <dt>Kotialue</dt><dd>{cleaner.homeDistrict}</dd>
        <dt>Osaaminen</dt><dd>{cleaner.skills.map((s) => SKILL[s]).join(", ")}</dd>
        <dt>Allergiat</dt><dd>{cleaner.allergies.length ? cleaner.allergies.join(", ") : "ei"}</dd>
        <dt>Tällä viikolla</dt><dd>{fmtHours(hours)} / {fmtHours(cleaner.maxWeeklyHours)} h</dd>
      </dl>

      {!absent ? (
        <section>
          <h3>Ilmoita poissaolo</h3>
          <div className="actions">
            <button type="button" className="btn danger" onClick={() => dispatch({ type: "markSick", cleanerId: cleaner.id, from: date, to: date })}>
              Sairas {fmtDate(date)}
            </button>
            <button type="button" className="btn" onClick={() => dispatch({ type: "markSick", cleanerId: cleaner.id, from: date, to: tomorrow })}>
              Sairas {fmtDate(date)} ja {fmtDate(tomorrow)}
            </button>
          </div>
          <p className="muted">Käynnit siirtyvät avoimiksi, ja niille haetaan tuuraaja.</p>
        </section>
      ) : (
        <section>
          <p className="note bad">{cleaner.name.split(" ")[0]} on merkitty sairaaksi.</p>
          <button type="button" className="btn" onClick={() => dispatch({ type: "undoSick", cleanerId: cleaner.id, date })}>
            Peru sairausmerkintä
          </button>
          <p className="muted">Avoimet käynnit palaavat hänelle. Jo tuuratut käynnit pysyvät tuuraajalla.</p>
        </section>
      )}

      <section>
        <h3>Käynnit {fmtDate(date)}</h3>
        {visits.length === 0 && <p className="muted">Ei käyntejä.</p>}
        <ul className="list">
          {visits.map((v) => {
            const c = world.customers.find((x) => x.id === v.customerId)!;
            return (
              <li key={v.id}>
                <button type="button" className="link" onClick={() => onOpenVisit(v.id)}>
                  {fmtTime(v.start)}–{fmtTime(v.start + v.durationMin)} {c.name}, {c.district}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
