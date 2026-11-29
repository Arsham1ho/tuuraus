import { useEffect, useState } from "react";
import { nextFreeSlots } from "../domain/reschedule";
import { WEIGHTS } from "../domain/rules";
import { rankSubstitutes, type Candidate, type Reason } from "../domain/substitutes";
import type { Visit, Weights, World } from "../domain/types";
import { useT } from "../i18n";
import type { Action } from "../state/store";
import { Icon } from "./Icon";
import { MiniMap } from "./MiniMap";
import type { Preview } from "./Timeline";

const TONE = { suunniteltu: "neutral", avoin: "bad", tuurattu: "accent", siirretty: "accent" } as const;

function reasonTone(r: Reason): string {
  switch (r.code) {
    case "knows":
    case "startSame": return "good";
    case "newHome": return "quiet";
    case "startConfirm":
    case "key": return "warn";
    default: return "";
  }
}

/** One reason as a compact chip; weekly hours as a tiny bar. Full sentences stay in the list's accessible label. */
function ReasonChip({ r, tone }: { r: Reason; tone: string }) {
  const t = useT();
  const cls = `rchip${tone ? " r-" + tone : ""}`;
  switch (r.code) {
    case "knows": return <li className={cls}>{t.chipKnows(r.n)}</li>;
    case "newHome": return <li className={cls}>{t.chipNew}</li>;
    case "drive": return <><li className={cls}>{t.chipDrive(t.hrs(r.km), r.min)}</li><li className={cls}>{t.eur(r.eur)}</li></>;
    case "startSame": return <li className={cls}>{t.chipStart(t.time(r.time))}</li>;
    case "startSlide":
    case "startConfirm": return <li className={cls}>{t.chipShift(t.time(r.time), `${r.shift > 0 ? "+" : ""}${r.shift}`)}</li>;
    case "hours": return (
      <li className="rchip hours" title={t.reason(r)}>
        <span className="hbar"><span style={{ width: `${Math.min(100, (r.h / r.max) * 100)}%` }} /></span>{t.hrs(r.h)}/{t.hrs(r.max)} h
      </li>
    );
    case "key": return <li className={cls}>{t.chipKey}</li>;
  }
}

/** Sliders for the four soft scores. Related weights move together so one slider means one idea. */
function WeightsEditor({ weights, onChange }: { weights: Weights; onChange: (w: Weights) => void }) {
  const t = useT();
  const rows: { key: string; label: string; value: number; max: number; shown: number; set: (n: number) => Weights }[] = [
    { key: "knows", label: t.wKnows, value: weights.knowsHomeBase, max: 80, shown: weights.knowsHomeMax, set: (n) => ({ ...weights, knowsHomeBase: n, knowsHomeMax: n ? n + 20 : 0, knowsHomePerVisit: n ? 5 : 0 }) },
    { key: "drive", label: t.wDrive, value: weights.shortDriveMax, max: 60, shown: weights.shortDriveMax, set: (n) => ({ ...weights, shortDriveMax: n }) },
    { key: "start", label: t.wStart, value: weights.startUnchanged, max: 40, shown: weights.startUnchanged, set: (n) => ({ ...weights, startUnchanged: n, startWithinSlide: Math.round(n / 2) }) },
    { key: "hours", label: t.wHours, value: weights.hoursBalanceMax, max: 40, shown: weights.hoursBalanceMax, set: (n) => ({ ...weights, hoursBalanceMax: n }) },
  ];
  const isDefault = JSON.stringify(weights) === JSON.stringify(WEIGHTS);
  return (
    <div className="weights">
      <p className="hint">{t.scoreIntro}</p>
      {rows.map((r) => (
        <label key={r.key} className="w-row">
          <span className="w-label">{r.label}<span className="muted">{t.upTo(r.shown)}</span></span>
          <input type="range" min={0} max={r.max} step={5} value={r.value} onChange={(e) => onChange(r.set(Number(e.target.value)))} />
        </label>
      ))}
      <p className="hint">{t.costNote}</p>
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
  onPreview: (p: Preview | null) => void;
  onOpenVisit: (id: string) => void;
  /** Inside the five-step flow the step itself moves on, so the panel's own "next" button is hidden. */
  inFlow?: boolean;
}

export function VisitPanel({ world, weights, visit, dispatch, onOpenCleaner, onShowMessages, onPreview, onOpenVisit, inFlow }: Props) {
  const t = useT();
  const [showAll, setShowAll] = useState(false);
  const [override, setOverride] = useState("");
  const c = world.customers.find((x) => x.id === visit.customerId)!;
  const regular = world.cleaners.find((x) => x.id === c.regularCleanerId)!;
  const current = world.cleaners.find((x) => x.id === visit.cleanerId);
  const isOpen = visit.status === "avoin";
  const moved = visit.start !== visit.originalStart || visit.date !== visit.originalDate;
  const nextOpen = world.visits
    .filter((v) => v.status === "avoin" && v.id !== visit.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start)[0];
  const nextOpenName = nextOpen ? world.customers.find((x) => x.id === nextOpen.customerId)!.name : "";

  const ranking = isOpen ? rankSubstitutes(world, visit, visit.date, weights) : null;
  const slots = ranking && ranking.candidates.length === 0 ? nextFreeSlots(world, visit, 3, weights) : [];
  const shown = ranking ? (showAll ? ranking.candidates : ranking.candidates.slice(0, 3)) : [];
  const top = ranking?.candidates[0];
  const previewOf = (k: Candidate): Preview => ({ cleanerId: k.cleaner.id, start: k.start, durationMin: visit.durationMin, label: c.name });

  // Show the best choice in the timeline straight away; hovering another candidate moves the preview.
  useEffect(() => {
    onPreview(top ? { cleanerId: top.cleaner.id, start: top.start, durationMin: visit.durationMin, label: c.name } : null);
    return () => onPreview(null);
  }, [top?.cleaner.id, top?.start, visit.id, visit.durationMin, c.name, onPreview]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="panel">
      <header className="p-head">
        <span className={`status t-${TONE[visit.status]}`}>{t.status[visit.status]}</span>
        <h2>{c.name}</h2>
        <p className="p-when">{t.date(visit.date)} {t.at} {t.time(visit.start)}–{t.time(visit.start + visit.durationMin)}</p>
        {moved && <p className="was">{t.agreed(t.date(visit.originalDate), t.time(visit.originalStart))}</p>}
      </header>

      <ul className="tags" aria-label={t.details}>
        <li className={`tag svc s-${visit.service}`}>{t.service(visit.service)}</li>
        <li className="tag">{c.district}</li>
        <li className="tag">{t.pkgOf(c.pkg)}</li>
        {c.pets.map((p) => <li key={p} className="tag warn">{t.pet(p)}</li>)}
        <li className="tag">{t.accessOf(c.access)}</li>
      </ul>
      <dl className="who-line">
        <div><dt>{t.regular}</dt><dd>{regular.name}</dd></div>
        {current && current.id !== regular.id && <div><dt>{t.doneBy}</dt><dd>{current.name}</dd></div>}
      </dl>

      {visit.needsCustomerConfirm && (
        <div className="note warn">
          <p>{t.confirmNote}</p>
          <div className="actions">
            <button type="button" className="btn secondary" onClick={() => dispatch({ type: "customerReply", visitId: visit.id, accepted: true })}>{t.customerConfirmed}</button>
            <button type="button" className="btn ghost" onClick={() => dispatch({ type: "customerReply", visitId: visit.id, accepted: false })}>{t.customerDeclined}</button>
          </div>
          <button type="button" className="link" onClick={onShowMessages}>{t.showDraft}</button>
        </div>
      )}

      {(visit.status === "tuurattu" || visit.status === "siirretty") && !visit.needsCustomerConfirm && (
        <div className="note good">
          <p>{t.coveredNote(current?.name ?? "")}</p>
          <button type="button" className="link" onClick={onShowMessages}>{t.showDraft}</button>
        </div>
      )}

      {!inFlow && visit.status !== "avoin" && visit.status !== "suunniteltu" && nextOpen && (
        <button type="button" className="btn primary next-btn" onClick={() => onOpenVisit(nextOpen.id)}>
          {t.nextOpen(nextOpenName)} <Icon name="right" size={16} />
        </button>
      )}

      {visit.status === "suunniteltu" && current && (
        <div className="note">
          <p>{t.plannedNote(current.name)}</p>
          <button type="button" className="link" onClick={() => onOpenCleaner(current.id)}>{t.openPerson(current.name)}</button>
        </div>
      )}

      {ranking && ranking.candidates.length > 0 && (
        <section className="p-sec">
          <h3>{t.suggested}</h3>
          <ol className="cands">
            {shown.map((k, i) => i > 0 ? (
              <li key={k.cleaner.id} className="cand-row"
                onMouseEnter={() => onPreview(previewOf(k))} onFocus={() => onPreview(previewOf(k))}
                onMouseLeave={() => top && onPreview(previewOf(top))}>
                <span className="cand-name">{k.cleaner.name}</span>
                <span className="score">{k.score} {t.pts}</span>
                <button type="button" className="btn secondary sm" aria-label={`${t.choose}: ${k.cleaner.name}`}
                  onClick={() => dispatch({ type: "assign", visitId: visit.id, cleanerId: k.cleaner.id })}>{t.chooseShort}</button>
              </li>
            ) : (
              <li key={k.cleaner.id} className={`cand${i === 0 ? " top" : ""}`}
                onMouseEnter={() => onPreview(previewOf(k))} onFocus={() => onPreview(previewOf(k))}
                onMouseLeave={() => top && onPreview(previewOf(top))}>
                <div className="cand-head">
                  <span className="cand-name">{k.cleaner.name}</span>
                  {i === 0 && <span className="cand-best">{t.best}</span>}
                  <span className="score" aria-label={t.scoreLabel(k.score)}>{k.score} {t.pts}</span>
                </div>
                <ul className="rchips" aria-label={k.reasons.map(t.reason).join(", ")}>
                  {k.reasons.map((r) => <ReasonChip key={r.code} r={r} tone={reasonTone(r)} />)}
                </ul>
                <button type="button" className={`btn ${i === 0 ? "primary" : "secondary"}`}
                  onClick={() => dispatch({ type: "assign", visitId: visit.id, cleanerId: k.cleaner.id })}>
                  {t.choose}
                </button>
              </li>
            ))}
          </ol>
          {ranking.candidates.length > 3 && (
            <button type="button" className="link" onClick={() => setShowAll(!showAll)}>
              {showAll ? t.showTop : t.showAll(ranking.candidates.length)}
            </button>
          )}
        </section>
      )}

      {ranking && ranking.candidates.length === 0 && (
        <section className="p-sec">
          <div className="note bad">
            <p><b>{t.noSub(t.date(visit.date))}</b></p>
            <p>{t.noSubBody}</p>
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
        <div className="more">
          {ranking.candidates.length > 0 && (
            <details className="disclosure">
              <summary>{t.showMap}</summary>
              <MiniMap customer={c.location} district={c.district} candidates={ranking.candidates.slice(0, 3)} />
            </details>
          )}
          {ranking.rejected.length > 0 && (
            <details className="disclosure">
              <summary>{t.whyNot} ({ranking.rejected.length})</summary>
              <ul className="rejected">
                {ranking.rejected.map((r) => <li key={r.cleaner.id}><b>{r.cleaner.name}</b><span className="muted">{t.reject(r.reason)}</span></li>)}
              </ul>
            </details>
          )}
          <details className="disclosure">
            <summary>{t.howScore}</summary>
            <WeightsEditor weights={weights} onChange={(w) => dispatch({ type: "setWeights", weights: w })} />
          </details>
          <details className="disclosure">
            <summary>{t.override}</summary>
            <form className="override" onSubmit={(e) => { e.preventDefault(); if (override) dispatch({ type: "assign", visitId: visit.id, cleanerId: override }); }}>
              <label htmlFor="ov" className="sr-only">{t.override}</label>
              <div className="row">
                <select id="ov" value={override} onChange={(e) => setOverride(e.target.value)}>
                  <option value="">{t.pickCleaner}</option>
                  {world.cleaners.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
                <button type="submit" className="btn secondary" disabled={!override}>{t.checkPick}</button>
              </div>
            </form>
          </details>
        </div>
      )}
    </div>
  );
}
