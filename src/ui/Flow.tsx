import { useState } from "react";
import { isAbsent } from "../domain/substitutes.js";
import { inRange, nextWorkingDay } from "../domain/time.js";
import type { Visit, World } from "../domain/types.js";
import type { Connection } from "../integrations/sms.js";
import { useT } from "../i18n.js";
import type { Action, Message, State, Step } from "../state/store.js";
import { Avatar, AvatarStack } from "./Avatar.js";
import { Icon } from "./Icon.js";
import { Messages } from "./Messages.js";
import { Segmented } from "./Segmented.js";
import type { Preview } from "./Timeline.js";
import { VisitPanel } from "./VisitPanel.js";

/** The visits touched by the absence being handled, in time order. */
export function affectedVisits(world: World, s: State): Visit[] {
  const { cleanerId, from, to } = s.flow;
  if (!cleanerId || !from || !to) return [];
  return world.visits
    .filter((v) => v.plannedCleanerId === cleanerId && inRange(v.originalDate, from, to))
    .sort((a, b) => a.originalDate.localeCompare(b.originalDate) || a.originalStart - b.originalStart);
}

export function stepsDone(s: State): boolean[] {
  const aff = affectedVisits(s.world, s);
  const open = aff.filter((v) => v.status === "avoin").length;
  const msgs = s.messages.filter((m) => aff.some((v) => v.id === m.visitId));
  const d1 = !!s.flow.cleanerId;
  return [
    d1,
    d1 && (s.flow.step > 2 || open === 0),
    d1 && open === 0,
    d1 && msgs.length > 0 && msgs.every((m) => m.status === "sent"),
    false,
  ];
}

/** The five-step bar. Steps after the first unlock once an absence is reported. */
export function Stepper({ state, dispatch }: { state: State; dispatch: (a: Action) => void }) {
  const t = useT();
  const done = stepsDone(state);
  const current = state.flow.step;
  return (
    <nav className="stepper" aria-label={t.flowTitle.join("")}>
      <ol>
        {t.flowSteps.map((name, i) => {
          const n = (i + 1) as Step;
          const enabled = n === 1 || !!state.flow.cleanerId;
          const isCurrent = n === current;
          return (
            <li key={name} className={`${isCurrent ? "current" : ""}${done[i] && !isCurrent ? " done" : ""}`}>
              <button type="button" disabled={!enabled} aria-current={isCurrent ? "step" : undefined}
                onClick={() => dispatch({ type: "flowGo", step: n })}>
                <span className="sr-only">{t.stepWord} </span>
                <span className="st-n">{done[i] && !isCurrent ? <><Icon name="check" size={13} /><span className="sr-only">{n} </span></> : n}</span>
                <span className="st-name">{name}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

interface PanelProps {
  state: State;
  dispatch: (a: Action) => void;
  onPreview: (p: Preview | null) => void;
  onOpenVisit: (id: string) => void;
  onShowMessages: () => void;
  conn: Connection;
  setConn: (c: Connection) => void;
  send: (m: Message) => void;
  onCopied: () => void;
  onReport: () => void;
}

export function StepPanel(p: PanelProps) {
  const { state, dispatch } = p;
  const t = useT();
  const { world, flow } = state;
  const aff = affectedVisits(world, state);
  const open = aff.filter((v) => v.status === "avoin");
  const cleaner = world.cleaners.find((c) => c.id === flow.cleanerId);
  const go = (step: Step) => dispatch({ type: "flowGo", step });
  const nav = (next: { step: Step; label?: string; primary?: boolean }) => (
    <div className="flow-nav">
      <span />
      {<button type="button" className={`btn ${next.primary === false ? "secondary" : "primary"}`} onClick={() => go(next.step)}>{next.label ?? t.next}<Icon name="right" size={16} /></button>}
    </div>
  );
  const custName = (v: Visit) => world.customers.find((c) => c.id === v.customerId)!.name;

  if (flow.step === 1) return <StepOne {...p} />;

  if (flow.step === 2) {
    return (
      <div className="panel flow-step">
        <header className="p-head">
          <span className="status">{t.flowStepAria(2, t.flowSteps[1])}</span>
          <h2>{open.length ? t.s2Title(open.length) : t.s2AllDone}</h2>

        </header>
        <ul className="aff">
          {aff.map((v) => {
            const sub = world.cleaners.find((c) => c.id === v.cleanerId);
            return (
              <li key={v.id}>
                <button type="button" className="vrow" onClick={() => p.onOpenVisit(v.id)}>
                  <Avatar name={custName(v)} size={34} home />
                  <span className="vbody"><b>{custName(v)}</b><span className="muted">{t.time(v.originalStart)} · {t.service(v.service)}{sub && v.status !== "avoin" ? ` · ${sub.name}` : ""}</span></span>
                  <span className={`chip st-${v.status}`}>{t.s5Statuses[v.status]}</span>
                </button>
              </li>
            );
          })}
        </ul>
        {open.length > 0 ? (
          <div className="stack">
            {open.length > 1 && (
              <button type="button" className="btn primary" title={t.autoFillHint}
                onClick={() => { for (const d of [...new Set(open.map((v) => v.date))]) dispatch({ type: "autoAssign", date: d }); go(3); }}>
                {t.s2Auto}
              </button>
            )}
            <button type="button" className={`btn ${open.length > 1 ? "secondary" : "primary"}`} onClick={() => go(3)}>{t.s2OneByOne}</button>
          </div>
        ) : nav({ step: 4 })}
      </div>
    );
  }

  if (flow.step === 3) {
    const current = open[0];
    const solved = aff.length - open.length;
    return (
      <div className="panel flow-step">
        <div className="progress">
          <span className="status">{current ? t.s3Progress(solved + 1, aff.length) : t.flowStepAria(3, t.flowSteps[2])}</span>
          <div className="dots" aria-hidden="true">
            {aff.map((v) => <span key={v.id} className={v.status === "avoin" ? (v === current ? "dot now" : "dot") : "dot ok"} />)}
          </div>
        </div>
        {current ? (
          <VisitPanel key={current.id + current.status} world={world} weights={state.weights} visit={current} dispatch={dispatch}
            onOpenCleaner={() => undefined} onShowMessages={p.onShowMessages} onPreview={p.onPreview} onOpenVisit={p.onOpenVisit} inFlow />
        ) : (
          <>
            <div className="done-card">
              <AvatarStack names={[...new Set(aff.map((v) => world.cleaners.find((x) => x.id === v.cleanerId)?.name).filter((n): n is string => !!n))]} size={44} />
              <span className="done-mark"><Icon name="check" size={20} /></span>
              <h2>{t.s3Done}</h2>

            </div>
            {nav({ step: 4 })}
          </>
        )}
      </div>
    );
  }

  if (flow.step === 4) {
    const msgs = state.messages.filter((m) => aff.some((v) => v.id === m.visitId));
    const allSent = msgs.length > 0 && msgs.every((m) => m.status === "sent");
    return (
      <div className="panel flow-step">
        <header className="p-head">
          <span className="status">{t.flowStepAria(4, t.flowSteps[3])}</span>
          <h2>{allSent ? t.s4AllSent : t.s4Title}</h2>

        </header>
        <div className="flow-msgs">
          <Messages messages={msgs} conn={p.conn} setConn={p.setConn} send={p.send} onCopied={p.onCopied} emptyText={t.s4None} />
        </div>
        {nav({ step: 5, primary: allSent || msgs.length === 0 })}
      </div>
    );
  }

  // step 5
  const waiting = aff.filter((v) => v.needsCustomerConfirm);
  const cost = aff.reduce((sum, v) => sum + (v.driveCost?.eur ?? 0), 0);
  const span = flow.from === flow.to ? t.date(flow.from!) : `${t.date(flow.from!)}–${t.date(flow.to!)}`;
  return (
    <div className="panel flow-step">
      <header className="p-head">
        <span className="status">{t.flowStepAria(5, t.flowSteps[4])}</span>
        <h2>{t.s5Title}</h2>
        {cleaner && <p className="p-when">{t.s5Lead(cleaner.name, span)}</p>}
      </header>
      <div className="stats">
        <div><b>{aff.length - open.length}/{aff.length}</b><span>{t.s5Covered}</span></div>
        <div><b>{waiting.length}</b><span>{t.s5Waiting}</span></div>
        <div><b>{t.eur(cost)}</b><span>{t.s5Cost}</span></div>
      </div>
      {open.length > 0 && (
        <div className="note bad"><p>{t.s5Reopened}</p><button type="button" className="link" onClick={() => go(3)}>{t.backToStep(3)}</button></div>
      )}
      <ul className="summary">
        {aff.map((v) => {
          const sub = world.cleaners.find((c) => c.id === v.cleanerId);
          return (
            <li key={v.id}>
              <div className="sum-main">
                <span className="sum-who"><Avatar name={custName(v)} size={30} home /><b>{custName(v)}</b></span>
                <span className="muted">{t.date(v.originalDate)} {t.time(v.originalStart)}</span>
              </div>
              <div className="sum-result">
                <span className={`chip st-${v.status}${v.needsCustomerConfirm ? " confirm" : ""}`}>{v.needsCustomerConfirm ? t.confirmShort : t.s5Statuses[v.status]}</span>
                {sub && v.status !== "avoin" && <span className="sum-sub"><Avatar name={sub.name} size={22} /><span className="muted">{sub.name} · {v.date !== v.originalDate ? `${t.date(v.date)} ` : ""}{t.time(v.start)}</span></span>}
              </div>
              {v.needsCustomerConfirm && (
                <div className="actions">
                  <button type="button" className="btn secondary sm" onClick={() => dispatch({ type: "customerReply", visitId: v.id, accepted: true })}>{t.customerConfirmed}</button>
                  <button type="button" className="btn ghost sm" onClick={() => dispatch({ type: "customerReply", visitId: v.id, accepted: false })}>{t.customerDeclined}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {state.log.length > 0 && (
        <details className="disclosure">
          <summary>{t.logTab} ({state.log.length})</summary>
          <ol className="log">{state.log.map((l) => <li key={l.id}><time>{l.at}</time><span>{t.log(l.ev)}</span></li>)}</ol>
        </details>
      )}
      <div className="flow-nav">
        <button type="button" className="link" onClick={p.onReport}>{t.report}</button>
        <button type="button" className="btn primary" onClick={() => dispatch({ type: "flowNew" })}>{t.s5New}</button>
      </div>
    </div>
  );
}

function StepOne({ state, dispatch }: PanelProps) {
  const t = useT();
  const { world, date, flow } = state;
  const [pick, setPick] = useState(flow.cleanerId ?? "c1");
  const [days, setDays] = useState<"1" | "2" | "5">("1");
  const [reason, setReason] = useState<"sairas" | "loma">("sairas");
  const picked = world.cleaners.find((c) => c.id === pick);
  const already = picked ? isAbsent(world, picked.id, date) : false;
  let to = date;
  for (let i = 1; i < Number(days); i++) to = nextWorkingDay(to);

  return (
    <div className="panel flow-step">
      <header className="p-head">
        <span className="status">{t.flowStepAria(1, t.flowSteps[0])}</span>
        <h2>{t.s1Title}</h2>

      </header>
      <div className="pick" role="radiogroup" aria-label={t.s1Title}>
        {world.cleaners.map((c) => {
          const absent = isAbsent(world, c.id, date);
          const day = world.visits.filter((v) => v.plannedCleanerId === c.id && v.originalDate === date);
          return (
            <button key={c.id} type="button" role="radio" aria-checked={pick === c.id} className="pick-row" onClick={() => setPick(c.id)}>
              <span className="radio" aria-hidden="true" />
              <Avatar name={c.name} size={38} muted={absent} photo={c.photo} />
              <span className="vbody"><b>{c.name}</b><span className="muted">{absent ? t.s1AlreadySick : t.s1Visits(day.length)}</span></span>
              <span className="minibar" aria-hidden="true">
                {day.map((v) => <i key={v.id} className={`s-${v.service}${absent ? " off" : ""}`} style={{ left: `${((v.originalStart - 480) / 600) * 100}%`, width: `${(v.durationMin / 600) * 100}%` }} />)}
              </span>
            </button>
          );
        })}
      </div>
      <div className="s1-opts">
        <Segmented ariaLabel={t.reportAbsence} value={reason} onChange={setReason}
          options={[{ value: "sairas", label: t.reasonSick }, { value: "loma", label: t.reasonHoliday }]} />
        <Segmented ariaLabel={t.reportAbsence} value={days} onChange={setDays}
          options={[{ value: "1", label: t.lenToday }, { value: "2", label: t.lenTwo }, { value: "5", label: t.lenWeek }]} />
      </div>
      {already ? (
        <div className="flow-nav"><span /><button type="button" className="btn primary" onClick={() => dispatch({ type: "flowGo", step: 2 })}>{t.next}<Icon name="right" size={16} /></button></div>
      ) : (
        <button type="button" className="btn danger" disabled={!picked}
          onClick={() => picked && dispatch({ type: "markSick", cleanerId: picked.id, from: date, to, reason })}>
          {reason === "loma" ? t.s1SubmitHoliday : t.s1Submit}: {picked?.name}
        </button>
      )}
    </div>
  );
}
