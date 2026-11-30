import { RULES } from "../domain/rules.js";
import { isHoliday, weekDays } from "../domain/time.js";
import type { World } from "../domain/types.js";
import { useT } from "../i18n.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";

const SPAN = RULES.dayEnd - RULES.dayStart;

/** The whole working week: one mini schedule per cleaner and day. Click a day to open it. */
export function WeekView({ world, date, onOpenDay }: { world: World; date: string; onOpenDay: (d: string) => void }) {
  const t = useT();
  const days = weekDays(date);
  const inWeek = world.visits.filter((v) => days.includes(v.date) || days.includes(v.originalDate));
  const absenceOf = (cid: string, d: string) => world.absences.find((a) => a.cleanerId === cid && d >= a.from && d <= a.to);
  const absenceDays = world.cleaners.reduce((n, c) => n + days.filter((d) => absenceOf(c.id, d)).length, 0);
  const cost = inWeek.reduce((sum, v) => sum + (v.cleanerId !== v.plannedCleanerId && v.driveCost ? v.driveCost.eur : 0), 0);
  const count = (st: string) => inWeek.filter((v) => v.status === st).length;

  return (
    <div className="week" role="region" aria-label={t.weekOf(t.date(days[0]))}>
      <ul className="week-kpis">
        <li><span className="k-icon"><Icon name="thermo" size={16} /></span><b>{absenceDays}</b><span>{t.wkAbsences}</span></li>
        <li><span className="k-icon"><Icon name="users" size={16} /></span><b>{count("tuurattu")}</b><span>{t.wkCovered}</span></li>
        <li><span className="k-icon"><Icon name="calendar" size={16} /></span><b>{count("siirretty")}</b><span>{t.wkMoved}</span></li>
        <li className={count("avoin") ? "bad" : ""}><span className="k-icon"><Icon name="alertCircle" size={16} /></span><b>{count("avoin")}</b><span>{t.wkOpen}</span></li>
        <li><span className="k-icon"><Icon name="arrow" size={16} /></span><b>{t.eur(cost)}</b><span>{t.wkCost}</span></li>
      </ul>
      <div className="week-scroll">
        <div className="week-grid" style={{ gridTemplateColumns: `150px repeat(${days.length}, minmax(96px, 1fr))` }}>
          <div />
          {days.map((d) => {
            const x = new Date(`${d}T12:00:00`);
            return (
              <div key={d} className={`wk-head${d === date ? " today" : ""}${isHoliday(d) ? " holiday" : ""}`}>
                <span>{x.toLocaleDateString(t.lang === "fi" ? "fi-FI" : "en-GB", { weekday: "short" }).replace(".", "")}</span>
                <b>{x.getDate()}.{x.getMonth() + 1}.</b>
              </div>
            );
          })}
          {world.cleaners.map((c) => (
            <div key={c.id} className="wk-row" style={{ display: "contents" }}>
              <div className="wk-who"><Avatar name={c.name} size={26} photo={c.photo} /><span>{c.name.split(" ")[0]}</span></div>
              {days.map((d) => {
                const abs = absenceOf(c.id, d);
                const mine = world.visits.filter((v) => v.date === d && v.cleanerId === c.id);
                const gaps = world.visits.filter((v) => v.originalDate === d && v.plannedCleanerId === c.id && v.status === "avoin");
                return (
                  <button key={d} type="button" className={`wk-cell${abs ? " absent" : ""}${isHoliday(d) ? " holiday" : ""}`}
                    title={t.openDay(t.date(d))} aria-label={`${c.name}, ${t.date(d)}${abs ? ", " + (abs.reason === "loma" ? t.onHoliday : t.sick) : ""}`}
                    onClick={() => onOpenDay(d)}>
                    {mine.map((v) => (
                      <i key={v.id} className={`s-${v.service}${v.status !== "suunniteltu" ? " sub" : ""}`}
                        style={{ left: `${((v.start - RULES.dayStart) / SPAN) * 100}%`, width: `${(v.durationMin / SPAN) * 100}%` }} />
                    ))}
                    {gaps.map((v) => (
                      <i key={v.id} className="gap" style={{ left: `${((v.originalStart - RULES.dayStart) / SPAN) * 100}%`, width: `${(v.durationMin / SPAN) * 100}%` }} />
                    ))}
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
