import { dayVisits, isAbsent, weekHours } from "../domain/substitutes.js";
import { nextWorkingDay } from "../domain/time.js";
import type { Cleaner, World } from "../domain/types.js";
import { useT } from "../i18n.js";
import type { Action } from "../state/store.js";
import { Avatar } from "./Avatar.js";

interface Props {
  world: World;
  cleaner: Cleaner;
  date: string;
  dispatch: (a: Action) => void;
  onOpenVisit: (id: string) => void;
}

export function CleanerPanel({ world, cleaner, date, dispatch, onOpenVisit }: Props) {
  const t = useT();
  const absent = isAbsent(world, cleaner.id, date);
  const visits = dayVisits(world, cleaner.id, date);
  const planned = world.visits.filter((v) => v.plannedCleanerId === cleaner.id && v.date === date && v.cleanerId !== cleaner.id);
  const hours = weekHours(world, cleaner.id, date);
  const tomorrow = nextWorkingDay(date);
  const load = Math.min(100, (hours / cleaner.maxWeeklyHours) * 100);
  const openMine = planned.filter((v) => v.status === "avoin").sort((a, b) => a.start - b.start);

  return (
    <div className="panel">
      <header className="p-head with-face">
        <Avatar name={cleaner.name} size={56} muted={absent} photo={cleaner.photo} />
        <div>
          <span className={`status ${absent ? "t-bad" : "t-neutral"}`}>{absent ? t.sick : t.cleaner}</span>
          <h2>{cleaner.name}</h2>
          <p className="p-when">{t.homeArea(cleaner.homeDistrict)}</p>
        </div>
      </header>

      <dl className="facts">
        <div><dt>{t.skills}</dt><dd>{cleaner.skills.map(t.service).join(", ")}</dd></div>
        <div><dt>{t.allergies}</dt><dd>{cleaner.allergies.length ? cleaner.allergies.map(t.pet).join(", ") : t.noAllergies}</dd></div>
        <div>
          <dt>{t.thisWeek}</dt>
          <dd className="load"><span>{t.hrs(hours)} / {t.hrs(cleaner.maxWeeklyHours)} h</span><span className="meter"><span style={{ width: `${load}%` }} /></span></dd>
        </div>
      </dl>

      {!absent ? (
        <section className="p-sec">
          <h3>{t.reportAbsence}</h3>
          <div className="stack">
            <button type="button" className="btn danger" onClick={() => dispatch({ type: "markSick", cleanerId: cleaner.id, from: date, to: date })}>
              {t.sickOn(t.date(date))}
            </button>
            <button type="button" className="btn secondary" onClick={() => dispatch({ type: "markSick", cleanerId: cleaner.id, from: date, to: tomorrow })}>
              {t.sickTwo(t.date(date), t.date(tomorrow))}
            </button>
          </div>

        </section>
      ) : (
        <section className="p-sec">
          <div className="note bad"><p>{t.sickNote(cleaner.name, t.date(date))}</p></div>
          {openMine.length > 0 && (
            <button type="button" className="btn primary" onClick={() => onOpenVisit(openMine[0].id)}>{t.findSubs(openMine.length)}</button>
          )}
          <button type="button" className="btn secondary" onClick={() => dispatch({ type: "undoSick", cleanerId: cleaner.id, date })}>{t.undo}</button>

        </section>
      )}

      <section className="p-sec">
        <h3>{t.visitsOn(t.date(date))}</h3>
        {visits.length === 0 && planned.length === 0 && <p className="muted">{t.noVisits}</p>}
        <ul className="vlist">
          {[...visits, ...planned].sort((a, b) => a.start - b.start).map((v) => {
            const c = world.customers.find((x) => x.id === v.customerId)!;
            const away = v.cleanerId !== cleaner.id;
            const who = world.cleaners.find((x) => x.id === v.cleanerId);
            return (
              <li key={v.id}>
                <button type="button" className="vrow" onClick={() => onOpenVisit(v.id)}>
                  <span className="vtime">{t.time(v.start)}</span>
                  <span className="vbody"><b>{c.name}</b><span className="muted">{c.district}{away ? ` · ${who ? t.coveredBy(who.name) : t.noCleaner.toLowerCase()}` : ""}</span></span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
