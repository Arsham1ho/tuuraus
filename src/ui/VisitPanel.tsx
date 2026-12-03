import { useEffect, useState, type CSSProperties } from "react";
import { nextFreeSlots } from "../domain/reschedule.js";
import { WEIGHTS } from "../domain/rules.js";
import { rankSubstitutes, type Candidate, type Reason, type RejectReason } from "../domain/substitutes.js";
import type { Visit, Weights, World } from "../domain/types.js";
import { useT } from "../i18n.js";
import type { Action } from "../state/store.js";
import { Avatar } from "./Avatar.js";
import { Icon, type IconName } from "./Icon.js";
import { MiniMap } from "./MiniMap.js";
import type { Preview } from "./Timeline.js";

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
    case "drive": return <><li className={cls}>{t.chipDrive(t.hrs(r.km), r.min)}</li><li className={cls} title={t.costNote}>{t.eur(r.eur)}</li></>;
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

const REJECT_ICON: Record<RejectReason["code"], IconName> = { absent: "thermo", noTime: "clock", skill: "wrench", allergy: "alertCircle", hoursFull: "calendar" };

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
          <span className="w-label">{r.label}<b className="w-val">{t.upTo(r.shown)}</b></span>
          <input type="range" min={0} max={r.max} step={5} value={r.value} style={{ "--p": `${(r.value / r.max) * 100}%` } as CSSProperties}
            onChange={(e) => onChange(r.set(Number(e.target.value)))} />
        </label>
      ))}
      <button type="button" className="btn secondary sm w-reset" disabled={isDefault} onClick={() => onChange(WEIGHTS)}><Icon name="reset" size={14} />{t.resetWeights}</button>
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
  const [pick, setPick] = useState<string | null>(null);
  const [slotIdx, setSlotIdx] = useState(0);
  const selected: Candidate | undefined = ranking?.candidates.find((k) => k.cleaner.id === pick) ?? ranking?.candidates[0];

  // The picked candidate (the best one at first) is shown in the timeline as a dashed outline.
  useEffect(() => {
    onPreview(selected ? { cleanerId: selected.cleaner.id, start: selected.start, durationMin: visit.durationMin, label: c.name } : null);
    return () => onPreview(null);
  }, [selected?.cleaner.id, selected?.start, visit.id, visit.durationMin, c.name, onPreview]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="panel">
      <header className="p-head with-face">
        <Avatar name={c.name} size={56} home photo={c.photo} />
        <div>
        <span className={`status t-${TONE[visit.status]}`}>{t.status[visit.status]}</span>
        <h2>{c.name}</h2>
        <p className="p-when">{t.date(visit.date)} {t.at} {t.time(visit.start)}–{t.time(visit.start + visit.durationMin)}</p>
        {moved && <p className="was">{t.agreed(t.date(visit.originalDate), t.time(visit.originalStart))}</p>}
        </div>
      </header>

      <ul className="tags" aria-label={t.details}>
        <li className={`tag svc s-${visit.service}`}>{t.service(visit.service)}</li>
        <li className="tag">{c.district}</li>
        <li className="tag">{t.pkgOf(c.pkg)}</li>
        {c.pets.map((p) => <li key={p} className="tag warn">{t.pet(p)}</li>)}
        <li className="tag">{t.accessOf(c.access)}</li>
      </ul>
      <dl className="who-line">
        <div className="who-face"><Avatar name={regular.name} size={30} muted={current?.id !== regular.id} /><div><dt>{t.regular}</dt><dd>{regular.name}</dd></div></div>
        {current && current.id !== regular.id && <div className="who-face"><Avatar name={current.name} size={30} /><div><dt>{t.doneBy}</dt><dd>{current.name}</dd></div></div>}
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

      {ranking && ranking.candidates.length > 0 && selected && (
        <section className="p-sec">
          <h3>{t.suggested}</h3>
          <ol className="cands" role="radiogroup" aria-label={t.suggested}>
            {shown.map((k, i) => {
              const on = k.cleaner.id === selected.cleaner.id;
              return (
                <li key={k.cleaner.id} className={`cand${on ? " top" : ""}`}>
                  <button type="button" role="radio" aria-checked={on} className="cand-opt" onClick={() => setPick(k.cleaner.id)}>
                    <span className="radio" aria-hidden="true" />
                    <Avatar name={k.cleaner.name} size={36} photo={k.cleaner.photo} />
                    <span className="cand-name">{k.cleaner.name}</span>
                    {i === 0 && <span className="cand-best">{t.best}</span>}
                    <span className="score" aria-label={t.scoreLabel(k.score)}>{k.score} {t.pts}</span>
                  </button>
                  {on && (
                    <ul className="rchips" aria-label={k.reasons.map(t.reason).join(", ")}>
                      {k.reasons.map((r) => <ReasonChip key={r.code} r={r} tone={reasonTone(r)} />)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
          {ranking.candidates.length > 3 && (
            <button type="button" className="link" onClick={() => setShowAll(!showAll)}>
              {showAll ? t.showTop : t.showAll(ranking.candidates.length)}
            </button>
          )}
          <button type="button" className="btn primary" onClick={() => dispatch({ type: "assign", visitId: visit.id, cleanerId: selected.cleaner.id })}>
            {t.choose}
          </button>
        </section>
      )}

      {ranking && ranking.candidates.length === 0 && (
        <section className="p-sec">
          <div className="note bad">
            <p><b>{t.noSub(t.date(visit.date))}</b></p>
          </div>
          <h3>{t.freeTimes}</h3>
          {slots.length === 0 && <p className="muted">{t.noSlots}</p>}
          <ul className="cands" role="radiogroup" aria-label={t.freeTimes}>
            {slots.map((s, i) => {
              const on = i === slotIdx;
              return (
                <li key={s.date + s.cleanerId} className={`cand${on ? " top" : ""}`}>
                  <button type="button" role="radio" aria-checked={on} className="cand-opt" onClick={() => setSlotIdx(i)}>
                    <span className="radio" aria-hidden="true" />
                    <Avatar name={s.cleanerName} size={36} />
                    <span className="cand-name slot-time">{t.date(s.date)} {t.at} {t.time(s.start)}</span>
                    <span className="score">{s.cleanerName.split(" ")[0]}{s.isRegular ? ` · ${t.isRegular}` : ""}</span>
                  </button>
                </li>
              );
            })}
          </ul>
          {slots[slotIdx] && (
            <button type="button" className="btn primary"
              onClick={() => { const sl = slots[slotIdx]; dispatch({ type: "reschedule", visitId: visit.id, date: sl.date, start: sl.start, cleanerId: sl.cleanerId }); }}>
              {t.propose}
            </button>
          )}
        </section>
      )}

      {ranking && (
        <details className="disclosure more-fold">
          <summary>{t.more}</summary>
          <div className="fold-body">
            {ranking.candidates.length > 0 && (
              <section>
                <h4>{t.showMap}</h4>
                <MiniMap customer={c.location} district={c.district} candidates={ranking.candidates.slice(0, 3)} />
              </section>
            )}
            {ranking.rejected.length > 0 && (
              <section>
                <h4>{t.whyNot} ({ranking.rejected.length})</h4>
                <ul className="rejected">
                  {[...ranking.rejected].sort((a, b) => a.reason.code.localeCompare(b.reason.code)).map((r) => (
                    <li key={r.cleaner.id}>
                      <Avatar name={r.cleaner.name} size={28} muted photo={r.cleaner.photo} />
                      <b>{r.cleaner.name}</b>
                      <span className={`chip rj-${r.reason.code}`} title={t.reject(r.reason)}><Icon name={REJECT_ICON[r.reason.code]} size={13} />{t.rejectShort(r.reason)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <section>
              <h4>{t.howScore}</h4>
              <WeightsEditor weights={weights} onChange={(w) => dispatch({ type: "setWeights", weights: w })} />
            </section>
            <section>
              <h4>{t.override}</h4>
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
            </section>
          </div>
        </details>
      )}
    </div>
  );
}
