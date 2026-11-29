import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_TODAY } from "./data/seed";
import { dayReportCsv } from "./domain/report";
import { isAbsent } from "./domain/substitutes";
import { nextWorkingDay, prevWorkingDay } from "./domain/time";
import { I18nProvider, useT, type Lang } from "./i18n";
import { gateway, sendWithRetry, type Connection } from "./integrations/sms";
import { useStore, type Message } from "./state/store";
import { CleanerPanel } from "./ui/CleanerPanel";
import { Icon } from "./ui/Icon";
import { Segmented } from "./ui/Segmented";
import { Timeline, type Preview, type Selection } from "./ui/Timeline";
import { VisitPanel } from "./ui/VisitPanel";

const LANG_KEY = "tuuraus-lang";
const THEME_KEY = "tuuraus-theme";
type Theme = "light" | "dark";

export default function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === "en" ? "en" : "fi"));
  const [theme, setTheme] = useState<Theme>(() => (document.documentElement.dataset.theme === "dark" ? "dark" : "light"));
  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    localStorage.setItem(THEME_KEY, next);
    setTheme(next);
  };
  return (
    <I18nProvider lang={lang}>
      <Planner lang={lang} setLang={setLang} theme={theme} toggleTheme={toggleTheme} />
    </I18nProvider>
  );
}

function Planner({ lang, setLang, theme, toggleTheme }: { lang: Lang; setLang: (l: Lang) => void; theme: Theme; toggleTheme: () => void }) {
  const t = useT();
  const [state, dispatch] = useStore();
  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<"msg" | "log">("msg");
  const [guideOpen, setGuideOpen] = useState(true);
  const [toast, setToast] = useState<"log" | "copied" | null>(null);
  const [conn, setConn] = useState<Connection>(gateway.connection);
  const [preview, setPreviewState] = useState<Preview | null>(null);
  const setPreview = useCallback((p: Preview | null) => setPreviewState(p), []);
  const { world, date } = state;
  const sideRef = useRef<HTMLElement>(null);
  const activityRef = useRef<HTMLElement>(null);
  const lastLog = useRef(state.log[0]?.id ?? 0);

  useEffect(() => { gateway.connection = conn; }, [conn]);

  // Esc closes the details and returns to the work queue.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelection(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // On narrow screens the panel is below the timeline: bring it into view when something is picked.
  useEffect(() => {
    if (selection && window.matchMedia("(max-width: 960px)").matches) {
      sideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selection]);

  // Short confirmation after every action that writes to the log.
  useEffect(() => {
    const top = state.log[0];
    if (!top) { lastLog.current = 0; return; }
    if (top.id !== lastLog.current) {
      lastLog.current = top.id;
      setToast("log");
    }
  }, [state.log]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), state.undo ? 6500 : 4000);
    return () => clearTimeout(id);
  }, [toast, state.log]);

  const openAll = world.visits.filter((v) => v.status === "avoin").sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const openToday = openAll.filter((v) => v.date === date);
  const confirmPending = world.visits.filter((v) => v.needsCustomerConfirm).length;
  const working = world.cleaners.filter((c) => !isAbsent(world, c.id, date)).length;
  const unsent = state.messages.filter((m) => m.status !== "sent").length;
  const dayVisits = world.visits.filter((v) => v.date === date);
  const dayHours = dayVisits.reduce((sum, v) => sum + v.durationMin, 0) / 60;
  const sendable = state.messages.filter((m) => m.status === "draft" || m.status === "failed");
  const dayCost = world.visits
    .filter((v) => v.date === date && v.driveCost && v.cleanerId !== v.plannedCleanerId)
    .reduce((sum, v) => sum + v.driveCost!.eur, 0);

  // Sends through the fake gateway with retries. Every attempt and the result go to the log.
  const send = async (m: Message) => {
    const customer = m.data.customer;
    dispatch({ type: "msgUpdate", id: m.id, status: "sending", attempts: 1 });
    const r = await sendWithRetry(gateway, m.id, {
      onAttempt: (n, res) => {
        if (!res.ok && n < 3) dispatch({ type: "msgUpdate", id: m.id, status: "sending", attempts: n + 1, ev: { k: "smsRetry", customer, attempt: n, error: res.error ?? "?" } });
      },
    });
    if (r.ok) dispatch({ type: "msgUpdate", id: m.id, status: "sent", attempts: r.attempts, ev: r.duplicate ? { k: "smsDuplicate", customer } : { k: "smsSent", customer, attempts: r.attempts } });
    else dispatch({ type: "msgUpdate", id: m.id, status: "failed", attempts: r.attempts, ev: { k: "smsGaveUp", customer, attempts: r.attempts } });
  };

  const downloadReport = () => {
    const csv = dayReportCsv(world, date, {
      headers: t.reportHeaders, status: (x) => t.status[x as keyof typeof t.status], service: t.service,
      time: t.time, date: t.date, yes: t.yes, no: t.no,
    }, lang === "fi" ? "," : ".");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url; a.download = `tuuraus-${date}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const visit = selection?.kind === "visit" ? world.visits.find((v) => v.id === selection.id) : undefined;
  const cleaner = selection?.kind === "cleaner" ? world.cleaners.find((c) => c.id === selection.id) : undefined;

  const go = (d: string) => { dispatch({ type: "setDate", date: d }); setSelection(null); };
  const openVisit = (id: string) => {
    const v = world.visits.find((x) => x.id === id);
    if (v && v.date !== date) dispatch({ type: "setDate", date: v.date });
    setSelection({ kind: "visit", id });
  };
  const showMessages = () => { setTab("msg"); activityRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  const visitByCustomer = (cid: string) => world.visits.find((v) => v.customerId === cid && v.originalDate === DEMO_TODAY);

  // Demo guide: each step ticks itself off from the real state.
  const v1 = visitByCustomer("m1"), v2 = visitByCustomer("m2"), v3 = visitByCustomer("m3");
  const steps = [
    { done: world.absences.some((a) => a.cleanerId === "c1" && a.from === DEMO_TODAY), go: () => { go(DEMO_TODAY); setSelection({ kind: "cleaner", id: "c1" }); } },
    { done: v1?.status === "tuurattu", go: () => v1 && openVisit(v1.id) },
    { done: v2?.status === "tuurattu", go: () => v2 && openVisit(v2.id) },
    { done: v3?.status === "siirretty", go: () => v3 && openVisit(v3.id) },
    { done: state.messages.some((m) => m.status === "sent"), go: showMessages },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const nextStep = steps.findIndex((s) => !s.done);

  const toastText = toast === "copied" ? t.copied : toast === "log" && state.log[0] ? t.log(state.log[0].ev) : "";
  const lastKind = toast === "log" ? state.log[0]?.ev.k : undefined;
  const toastTone = lastKind === "smsRetry" || lastKind === "declined" ? "warn" : lastKind === "smsGaveUp" ? "bad" : "good";
  const canUndo = toast === "log" && !!state.undo && lastKind !== "undone";

  return (
    <div className="app">
      <header className="top glass">
        <div className="brand">
          <h1>Tuuraus</h1>
          <p>{t.subtitle}</p>
        </div>
        <div className="top-actions">
          <Segmented ariaLabel="Kieli / Language" value={lang} onChange={setLang}
            options={[{ value: "fi", label: "FI" }, { value: "en", label: "EN" }]} />
          <button type="button" className="btn ghost icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? t.themeLight : t.themeDark} title={theme === "dark" ? t.themeLight : t.themeDark}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
          </button>
          <button type="button" className="btn ghost" onClick={() => { if (confirm(t.resetConfirm)) { dispatch({ type: "reset" }); setSelection(null); } }}>
            {t.reset}
          </button>
        </div>
      </header>

      <section className="guide glass" aria-label={t.guideTitle}>
        <div className="guide-head">
          <h2>{t.guideTitleParts[0]}<em className="hl">{t.guideTitleParts[1]}</em></h2>
          <span className="guide-count">{doneCount === steps.length ? t.guideDone : t.guideProgress(doneCount, steps.length)}</span>
          <button type="button" className="link" onClick={() => setGuideOpen(!guideOpen)} aria-expanded={guideOpen}>
            {guideOpen ? t.guideHide : t.guideShow}
          </button>
        </div>
        {guideOpen && (
          <ol className="steps">
            {steps.map((s, i) => {
              const [pre, bold, post] = t.steps[i];
              return (
                <li key={i} className={s.done ? "done" : i === nextStep ? "next" : ""}>
                  <span className="step-n">{s.done ? <Icon name="check" size={12} /> : i + 1}</span>
                  <span className="step-text">{pre}{bold && <b>{bold}</b>}{post}</span>
                  {!s.done && i === nextStep && <button type="button" className="link" onClick={s.go}>{t.show}</button>}
                </li>
              );
            })}
          </ol>
        )}
      </section>

      <div className="daybar">
        <div className="daynav">
          <button type="button" className="btn ghost icon-btn" onClick={() => go(prevWorkingDay(date))} disabled={date <= DEMO_TODAY} aria-label={t.prevDay}><Icon name="left" size={18} /></button>
          <h2 className="day">{t.date(date)} 2026</h2>
          <button type="button" className="btn ghost icon-btn" onClick={() => go(nextWorkingDay(date))} aria-label={t.nextDay}><Icon name="right" size={18} /></button>
          {date !== DEMO_TODAY && <button type="button" className="link" onClick={() => go(DEMO_TODAY)}>{t.toDemoDay}</button>}
        </div>
        <div className="day-actions">
          <p className="status-line" role="status">
            {openToday.length > 0
              ? <span className="s-bad">{t.openCount(openToday.length)}</span>
              : <span className="s-ok">{t.allCovered}</span>}
            {confirmPending > 0 && <span className="s-warn">{t.confirmPending(confirmPending)}</span>}
            <span>{t.working(working, world.cleaners.length)}</span>
            {dayCost > 0 && <span title={t.costNote}>{t.dayCost(t.eur(dayCost))}</span>}
          </p>
          {openToday.length > 1 && (
            <button type="button" className="btn primary" title={t.autoFillHint} onClick={() => { dispatch({ type: "autoAssign", date }); setSelection(null); }}>
              {t.autoFill}
            </button>
          )}
          <button type="button" className="btn secondary" onClick={downloadReport}>{t.report}</button>
        </div>
      </div>

      {state.error && (
        <div className="alert" role="alert">
          <span>{t.error(state.error)}</span>
          <button type="button" className="btn ghost icon-btn" aria-label={t.dismiss} onClick={() => dispatch({ type: "clearError" })}><Icon name="x" size={16} /></button>
        </div>
      )}

      <main className="grid">
        <section className="surface glass tl-card">
          <Timeline world={world} date={date} selection={selection} onSelect={setSelection} preview={visit?.status === "avoin" ? preview : null} />
          <p className="legend">
            <span><i className="sw s-kotisiivous" />{t.service("kotisiivous")}</span>
            <span><i className="sw s-ikkunanpesu" />{t.service("ikkunanpesu")}</span>
            <span><i className="sw s-muuttosiivous" />{t.service("muuttosiivous")}</span>
            <span><i className="sw open" />{t.noCleaner}</span>
          </p>
        </section>

        <aside className="surface glass side" ref={sideRef} aria-label={t.details}>
          {selection && (
            <button type="button" className="link back" onClick={() => setSelection(null)}><Icon name="left" size={14} />{t.queue}</button>
          )}
          <div key={selection ? selection.kind + selection.id : "queue"} className="swap">
            {visit ? (
              <VisitPanel key={visit.id + visit.status} world={world} weights={state.weights} visit={visit} dispatch={dispatch}
                onOpenCleaner={(id) => setSelection({ kind: "cleaner", id })} onShowMessages={showMessages} onPreview={setPreview} onOpenVisit={openVisit} />
            ) : cleaner ? (
              <CleanerPanel world={world} cleaner={cleaner} date={date} dispatch={dispatch} onOpenVisit={openVisit} />
            ) : (
              <div className="panel">
                <header className="p-head">
                  <h2>{t.queue}</h2>
                  <p className="p-when">{openAll.length ? t.queueSub(openAll.length) : t.queueNone}</p>
                </header>
                {openAll.length === 0 ? (
                  <div className="empty">
                    <div className="stats" aria-label={t.overview}>
                      <div><b>{dayVisits.length}</b><span>{t.statVisits}</span></div>
                      <div><b>{t.hrs(dayHours)}</b><span>{t.statHours}</span></div>
                      <div><b>{working}/{world.cleaners.length}</b><span>{t.statWorking}</span></div>
                    </div>
                    <p>{t.allDone}</p>
                    <p className="muted">{t.emptyHelp}</p>
                    {!steps[0].done && date === DEMO_TODAY && <button type="button" className="btn primary" onClick={steps[0].go}>{t.startDemo}</button>}
                  </div>
                ) : (
                  <ul className="vlist">
                    {openAll.map((v) => {
                      const c = world.customers.find((x) => x.id === v.customerId)!;
                      const reg = world.cleaners.find((x) => x.id === c.regularCleanerId)!;
                      return (
                        <li key={v.id}>
                          <button type="button" className="vrow" onClick={() => openVisit(v.id)}>
                            <span className="vtime">{t.time(v.start)}<small>{t.date(v.date).split(" ")[0]}</small></span>
                            <span className="vbody"><b>{c.name}</b><span className="muted">{c.district} · {t.regularOf(reg.name)}</span></span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}
          </div>
        </aside>
      </main>

      <section className="surface glass activity" ref={activityRef}>
        <div className="activity-head">
          <Segmented ariaLabel={t.tabsLabel} value={tab} onChange={setTab} options={[
            { value: "msg", label: <>{t.messages}{unsent > 0 && <span className="count">{unsent}</span>}</> },
            { value: "log", label: <>{t.logTab}{state.log.length > 0 && <span className="count n">{state.log.length}</span>}</> },
          ]} />
        </div>

        {tab === "msg" ? (
          state.messages.length === 0 ? <p className="muted pad">{t.messagesEmpty}</p> : (
            <>
              <div className="msg-bar">
                <div className="conn">
                  <span className="conn-label">{t.connection}</span>
                  <Segmented ariaLabel={t.connection} value={conn} onChange={setConn}
                    options={[{ value: "ok", label: t.conn.ok }, { value: "flaky", label: t.conn.flaky, tone: "warn" }, { value: "down", label: t.conn.down, tone: "bad" }]} />
                </div>
                {sendable.length > 1 && <button type="button" className="btn secondary" onClick={() => sendable.forEach(send)}>{t.sendAll(sendable.length)}</button>}
              </div>
              {conn !== "ok" && <p className="hint conn-hint">{t.connHint}</p>}
              <ul className="msgs">
                {state.messages.map((m) => {
                  const text = t.message(m.data);
                  const busy = m.status === "sending";
                  return (
                    <li key={m.id} className={`msg st-${m.status}`} aria-busy={busy}>
                      <div className="msg-head">
                        <span className="msg-to">{m.data.customer}<span className="muted"> · {t.sms}</span></span>
                        <span className={`msg-state ${m.status}`}>
                          {m.status === "sending" && <span className="spinner" aria-hidden="true" />}
                          {m.status === "draft" ? t.draft : m.status === "sending" ? t.sending(m.attempts) : m.status === "sent" ? t.sent : t.failed}
                        </span>
                      </div>
                      <p className="bubble">{text}</p>
                      {m.status !== "sent" && (
                        <div className="actions">
                          <button type="button" className="btn ghost" disabled={busy} onClick={() => { navigator.clipboard?.writeText(text); setToast("copied"); }}>{t.copy}</button>
                          <button type="button" className={`btn ${m.status === "failed" ? "danger-outline" : "primary"}`} disabled={busy} onClick={() => send(m)}>
                            {m.status === "failed" ? t.tryAgain : t.send}
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )
        ) : state.log.length === 0 ? <p className="muted pad">{t.logEmpty}</p> : (
          <ol className="log">{state.log.map((l) => <li key={l.id}><time>{l.at}</time><span>{t.log(l.ev)}</span></li>)}</ol>
        )}
      </section>

      <footer>{t.footer}</footer>

      <div className={`toast t-${toastTone}${toast ? " show" : ""}`} role="status" aria-live="polite">
        {toastText && <><Icon name={toastTone === "good" ? "checkCircle" : "alertCircle"} size={17} /><span>{toastText}</span></>}
        {canUndo && <button type="button" className="toast-action" onClick={() => { dispatch({ type: "undo" }); setSelection(null); }}>{t.undoAction}</button>}
      </div>
    </div>
  );
}
