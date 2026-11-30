import { DEMO_TODAY } from "../data/seed.js";
import { weekDays } from "../domain/time.js";
import type { World } from "../domain/types.js";
import { useT } from "../i18n.js";
import { Icon } from "./Icon.js";

const locale = (lang: string) => (lang === "fi" ? "fi-FI" : "en-GB");
const at = (iso: string) => new Date(`${iso}T12:00:00`);

/** ISO week number, shown on the tile in the week view. */
function isoWeek(iso: string): number {
  const d = at(iso);
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const jan4 = new Date(d.getFullYear(), 0, 4);
  return 1 + Math.round(((d.getTime() - jan4.getTime()) / 86400000 - 3 + ((jan4.getDay() + 6) % 7)) / 7);
}

/**
 * The date as a calendar tile with the full day name, and the working week as a strip
 * of five days; a red dot marks a day that still has a visit without a cleaner.
 */
export function DayNav({ world, date, view, onPrev, onNext, prevDisabled, onPick }: {
  world: World;
  date: string;
  view: "day" | "week";
  onPrev: () => void;
  onNext: () => void;
  prevDisabled: boolean;
  onPick: (d: string) => void;
}) {
  const t = useT();
  const loc = locale(t.lang);
  const d = at(date);
  const days = weekDays(date);
  const month = d.toLocaleDateString(loc, { month: "short" }).replace(".", "");
  const weekday = d.toLocaleDateString(loc, { weekday: "long" });
  const full = d.toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric" });
  const openOn = (day: string) => world.visits.some((v) => v.date === day && v.status === "avoin");

  return (
    <div className="daynav">
      <button type="button" className="btn ghost icon-btn" onClick={onPrev} disabled={prevDisabled} aria-label={t.prevDay}><Icon name="left" size={18} /></button>
      <div className="cal-tile" aria-hidden="true">
        <span>{view === "week" ? (t.lang === "fi" ? "VK" : "WK") : month}</span>
        <b>{view === "week" ? isoWeek(date) : d.getDate()}</b>
      </div>
      <h2 className="day">
        {view === "week"
          ? <><span className="day-main">{t.date(days[0])}–{t.date(days[days.length - 1])}</span><span className="day-sub">{d.getFullYear()}</span></>
          : <><span className="day-main">{weekday}</span><span className="day-sub">{full}</span></>}
      </h2>
      <button type="button" className="btn ghost icon-btn" onClick={onNext} aria-label={t.nextDay}><Icon name="right" size={18} /></button>
      {view === "day" && (
        <ol className="week-strip" aria-label={t.weekOf(t.date(days[0]))}>
          {days.map((day) => {
            const x = at(day);
            return (
              <li key={day}>
                <button type="button" aria-current={day === date ? "date" : undefined} onClick={() => onPick(day)} disabled={day < DEMO_TODAY}
                  aria-label={x.toLocaleDateString(loc, { weekday: "long", day: "numeric", month: "long" })}>
                  <span>{x.toLocaleDateString(loc, { weekday: "short" }).replace(".", "").slice(0, 2)}</span>
                  <b>{x.getDate()}</b>
                  {openOn(day) && <i className="strip-dot" aria-hidden="true" />}
                </button>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
