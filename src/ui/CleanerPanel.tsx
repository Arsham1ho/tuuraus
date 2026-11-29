import { dayVisits, isAbsent, weekHours } from "../domain/substitutes";
import { nextWorkingDay } from "../domain/time";
import type { Cleaner, World } from "../domain/types";
import { useT } from "../i18n";
import type { Action } from "../state/store";
import { Avatar, Icon } from "./Icon";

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

  return (
    <div className="panel">
      <header className="p-head row-head">
        <Avatar id={cleaner.id} name={cleaner.name} size={44} muted={absent} />
        <div>
          {absent && <span className="badge t-bad">{t.sick}</span>}
          <h2>{cleaner.name}</h2>
          <p className="p-sub">{t.homeArea(cleaner.homeDistrict)}</p>
        </div>
      </header>

      <dl className="facts">
        <div><dt><Icon name="check" size={14} />{t.skills}</dt><dd>{cleaner.skills.map(t.service).join(", ")}</dd></div>
        <div><dt><Icon name="paw" size={14} />{t.allergies}</dt><dd>{cleaner.allergies.length ? cleaner.allergies.map(t.pet).join(", ") : t.noAllergies}</dd></div>
        <div>
          <dt><Icon name="calendar" size={14} />{t.thisWeek}</dt>
          <dd className="load"><span>{t.hrs(hours)} / {t.hrs(cleaner.maxWeeklyHours)} h</span><span className="meter small"><span style={{ width: `${load}%` }} /></span></dd>
        </div>
      </dl>

      {!absent ? (
        <section className="p-sec">
          <h3>{t.reportAbsence}</h3>
          <div className="stack">
            <button type="button" className="btn danger block-btn" onClick={() => dispatch({ type: "markSick", cleanerId: cleaner.id, from: date, to: date })}>
              <Icon name="thermometer" size={16} />{t.sickOn(t.date(date))}
            </button>
            <button type="button" className="btn secondary block-btn" onClick={() => dispatch({ type: "markSick", cleanerId: cleaner.id, from: date, to: tomorrow })}>
              {t.sickTwo(t.date(date), t.date(tomorrow))}
            </button>
          </div>
          <p className="hint">{t.sickHint}</p>
        </section>
      ) : (
        <section className="p-sec">
          <div className="callout bad"><Icon name="thermometer" size={16} /><p>{t.sickNote(cleaner.name, t.date(date))}</p></div>
          <button type="button" className="btn secondary block-btn" onClick={() => dispatch({ type: "undoSick", cleanerId: cleaner.id, date })}>
            <Icon name="undo" size={16} />{t.undo}
          </button>
          <p className="hint">{t.undoHint}</p>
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
                  <Icon name="right" size={16} className="chev" />
                </button>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
