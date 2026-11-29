import { useState } from "react";
import { nextFreeSlots } from "../domain/reschedule";
import { rankSubstitutes, type Reason } from "../domain/substitutes";
import { WEIGHTS } from "../domain/rules";
import type { Visit, Weights, World } from "../domain/types";
import { useT } from "../i18n";
import type { Action } from "../state/store";
import { Avatar, Icon } from "./Icon";
import { MiniMap } from "./MiniMap";

const TONE = { suunniteltu: "neutral", avoin: "bad", tuurattu: "accent", siirretty: "accent" } as const;

function reasonIcon(r: Reason): { icon: "home" | "car" | "clock" | "calendar" | "key"; tone: string } {
  switch (r.code) {
    case "knows": return { icon: "home", tone: "good" };
    case "newHome": return { icon: "home", tone: "quiet" };
    case "drive": return { icon: "car", tone: "" };
    case "startSame": return { icon: "clock", tone: "good" };
    case "startSlide": return { icon: "clock", tone: "" };
    case "startConfirm": return { icon: "clock", tone: "warn" };
    case "hours": return { icon: "calendar", tone: "" };
    case "key": return { icon: "key", tone: "warn" };
  }
}

/** Sliders for the four soft scores. Related weights move together so one slider means one idea. */
function WeightsEditor({ weights, onChange }: { weights: Weights; onChange: (w: Weights) => void }) {
  const t = useT();
  const rows: { key: string; label: string; value: number; max: number; set: (n: number) => Weights }[] = [
    { key: "knows", label: t.wKnows, value: weights.knowsHomeBase, max: 80, set: (n) => ({ ...weights, knowsHomeBase: n, knowsHomeMax: n + 20 * Math.sign(n), knowsHomePerVisit: n ? 5 : 0 }) },
    { key: "drive", label: t.wDrive, value: weights.shortDriveMax, max: 60, set: (n) => ({ ...weights, shortDriveMax: n }) },
    { key: "start", label: t.wStart, value: weights.startUnchanged, max: 40, set: (n) => ({ ...weights, startUnchanged: n, startWithinSlide: Math.round(n / 2) }) },
    { key: "hours", label: t.wHours, value: weights.hoursBalanceMax, max: 40, set: (n) => ({ ...weights, hoursBalanceMax: n }) },
  ];
  const isDefault = JSON.stringify(weights) === JSON.stringify(WEIGHTS);
  return (
    <div className="weights">
      <p className="hint">{t.scoreIntro}</p>
      {rows.map((r) => (
        <label key={r.key} className="w-row">
          <span className="w-label">{r.label}<span className="muted">{t.upTo(r.key === "knows" ? r.value + 20 * Math.sign(r.value) : r.value)}</span></span>
          <input type="range" min={0} max={r.max} step={5} value={r.value} onChange={(e) => onChange(r.set(Number(e.target.value)))} />
        </label>
      ))}
      <button type="button" className="link" disabled={isDefault} onClick={() => onChange(WEIGHTS)}>{t.resetWeights}</button>
    </div>
  );
}

interface Props {
  world: World;
  weights: Weights;
  visit: Visit;
  dispatch: (a: Action) => void;
  onOpenCleaner: (id: string) => void;
  onShowMessages: () => void;
}

export function VisitPanel({ world, weights, visit, dispatch, onOpenCleaner, onShowMessages }: Props) {
  const t = useT();
  const [showAll, setShowAll] = useState(false);
  const [override, setOverride] = useState("");
  const c = world.customers.find((x) => x.id === visit.customerId)!;
  const regular = world.cleaners.find((x) => x.id === c.regularCleanerId)!;
  const current = world.cleaners.find((x) => x.id === visit.cleanerId);
  const isOpen = visit.status === "avoin";
  const moved = visit.start !== visit.originalStart || visit.date !== visit.originalDate;

  const ranking = isOpen ? rankSubstitutes(world, visit, visit.date, weights) : null;
  const slots = ranking && ranking.candidates.length === 0 ? nextFreeSlots(world, visit, 3, weights) : [];
  const shown = ranking ? (showAll ? ranking.candidates : ranking.candidates.slice(0, 3)) : [];
  const best = ranking?.candidates[0]?.score || 1;

  return (
    <div className="panel">
      <header className="p-head">
        <span className={`badge t-${TONE[visit.status]}`}>{t.status[visit.status]}</span>
        <h2>{c.name}</h2>
        <p className="p-sub">{c.district} · {t.service(visit.service)}</p>
      </header>

      <div className="when">
        <Icon name="calendar" size={16} />
        <div>
          <b>{t.date(visit.date)} {t.at} {t.time(visit.start)}–{t.time(visit.start + visit.durationMin)}</b>
          {moved && <span className="was">{t.agreed(t.date(visit.originalDate), t.time(visit.originalStart))}</span>}
        </div>
      </div>

      <dl className="facts">
        <div><dt><Icon name="user" size={14} />{t.regular}</dt><dd>{regular.name}</dd></div>
        {current && current.id !== regular.id && <div><dt><Icon name="user" size={14} />{t.doneBy}</dt><dd>{current.name}</dd></div>}
        <div><dt><Icon name="package" size={14} />{t.pkg}</dt><dd>{t.pkgOf(c.pkg)}</dd></div>
        <div><dt><Icon name="paw" size={14} />{t.pets}</dt><dd>{c.pets.length ? c.pets.map(t.pet).join(", ") : t.noPets}</dd></div>
        <div><dt><Icon name="key" size={14} />{t.access}</dt><dd>{t.accessOf(c.access)}</dd></div>
      </dl>

      {visit.needsCustomerConfirm && (
        <div className="callout warn">
          <Icon name="clock" size={16} />
          <div className="callout-body">
            <p>{t.confirmNote} <button type="button" className="link" onClick={onShowMessages}>{t.showDraft}</button></p>
            <div className="actions">
              <button type="button" className="btn secondary" onClick={() => dispatch({ type: "customerReply", visitId: visit.id, accepted: true })}><Icon name="check" size={15} />{t.customerConfirmed}</button>
              <button type="button" className="btn ghost" onClick={() => dispatch({ type: "customerReply", visitId: visit.id, accepted: false })}><Icon name="x" size={15} />{t.customerDeclined}</button>
            </div>
          </div>
        </div>
      )}

      {(visit.status === "tuurattu" || visit.status === "siirretty") && !visit.needsCustomerConfirm && (
        <div className="callout good">
          <Icon name="check" size={16} />
          <p>{t.coveredNote(current?.name ?? "")} <button type="button" className="link" onClick={onShowMessages}>{t.showDraft}</button></p>
        </div>
      )}

      {visit.status === "suunniteltu" && current && (
        <div className="callout">
          <Icon name="info" size={16} />
          <p>{t.plannedNote(current.name)}{" "}
            <button type="button" className="link" onClick={() => onOpenCleaner(current.id)}>{t.openPerson(current.name)}</button></p>
        </div>
      )}

      {ranking && ranking.candidates.length > 0 && (
        <section className="p-sec">
          <MiniMap customer={c.location} district={c.district} candidates={ranking.candidates.slice(0, 3)} />
          <h3>{t.suggested}</h3>
          <ol className="cands">
            {shown.map((k, i) => (
              <li key={k.cleaner.id} className={`cand${i === 0 ? " top" : ""}`}>
                <div className="cand-head">
                  <Avatar id={k.cleaner.id} name={k.cleaner.name} size={34} />
                  <div className="cand-title">
                    <span className="cand-name">{k.cleaner.name}</span>
                    {i === 0 && <span className="cand-best">{t.best}</span>}
                  </div>
                  <span className="score"><b>{k.score}</b> {t.pts}</span>
                </div>
                <div className="meter" role="img" aria-label={t.scoreLabel(k.score)}><span style={{ width: `${Math.max(6, (k.score / best) * 100)}%` }} /></div>
                <ul className="reasons">
                  {k.reasons.map((r) => {
                    const ri = reasonIcon(r);
                    const text = t.reason(r);
                    return <li key={r.code} className={ri.tone ? `r-${ri.tone}` : ""}><Icon name={ri.icon} size={14} />{text}</li>;
                  })}
                </ul>
                <button type="button" className={`btn ${i === 0 ? "primary" : "secondary"} block-btn`}
                  onClick={() => dispatch({ type: "assign", visitId: visit.id, cleanerId: k.cleaner.id })}>
                  {t.choose}
                </button>
              </li>
            ))}
          </ol>
          {ranking.candidates.length > 3 && (
            <button type="button" className="link more" onClick={() => setShowAll(!showAll)}>
              {showAll ? t.showTop : t.showAll(ranking.candidates.length)}
            </button>
          )}
        </section>
      )}

      {ranking && ranking.candidates.length === 0 && (
        <section className="p-sec">
          <div className="callout bad">
            <Icon name="alert" size={16} />
            <p><b>{t.noSub(t.date(visit.date))}</b><br />{t.noSubBody}</p>
          </div>
          <h3>{t.freeTimes}</h3>
          {slots.length === 0 && <p className="muted">{t.noSlots}</p>}
          <ul className="slots">
            {slots.map((s, i) => (
              <li key={s.date + s.cleanerId} className={`slot${i === 0 ? " top" : ""}`}>
                <div className="slot-when">
                  <b>{t.date(s.date)} {t.at} {t.time(s.start)}</b>
                  <span className="muted">{s.cleanerName}{s.isRegular ? ` · ${t.isRegular}` : s.knows ? ` · ${t.knowsHome}` : ""}</span>
                </div>
                <button type="button" className={`btn ${i === 0 ? "primary" : "secondary"}`}
                  onClick={() => dispatch({ type: "reschedule", visitId: visit.id, date: s.date, start: s.start, cleanerId: s.cleanerId })}>
                  {t.propose}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ranking && (
        <details className="disclosure">
          <summary>{t.howScore}</summary>
          <WeightsEditor weights={weights} onChange={(w) => dispatch({ type: "setWeights", weights: w })} />
        </details>
      )}

      {ranking && ranking.rejected.length > 0 && (
        <details className="disclosure">
          <summary>{t.whyNot} <span className="count n">{ranking.rejected.length}</span></summary>
          <ul className="rejected">
            {ranking.rejected.map((r) => (
              <li key={r.cleaner.id}><Avatar id={r.cleaner.id} name={r.cleaner.name} size={22} muted /><span><b>{r.cleaner.name}</b><span className="muted">{t.reject(r.reason)}</span></span></li>
            ))}
          </ul>
        </details>
      )}

      {isOpen && (
        <form className="override" onSubmit={(e) => { e.preventDefault(); if (override) dispatch({ type: "assign", visitId: visit.id, cleanerId: override }); }}>
          <label htmlFor="ov">{t.override}</label>
          <div className="row">
            <select id="ov" value={override} onChange={(e) => setOverride(e.target.value)}>
              <option value="">{t.pickCleaner}</option>
              {world.cleaners.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <button type="submit" className="btn secondary" disabled={!override}>{t.checkPick}</button>
          </div>
          <p className="hint">{t.rulesHint}</p>
        </form>
      )}
    </div>
  );
}
