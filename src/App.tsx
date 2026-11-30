import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_TODAY } from "./data/seed.js";
import { dayReportCsv } from "./domain/report.js";
import { nextWorkingDay, prevWorkingDay, weekDays } from "./domain/time.js";
import { I18nProvider, useT, type Lang } from "./i18n.js";
import type { Connection } from "./integrations/sms.js";
import { useStore, type Message } from "./state/store.js";
import { CleanerPanel } from "./ui/CleanerPanel.js";
import { StepPanel, Stepper } from "./ui/Flow.js";
import { Icon } from "./ui/Icon.js";
import { Logo } from "./ui/Logo.js";
import { SettingsMenu } from "./ui/SettingsMenu.js";
import { Timeline, type Preview, type Selection } from "./ui/Timeline.js";
import { VisitPanel } from "./ui/VisitPanel.js";
import { Segmented } from "./ui/Segmented.js";
import { WeekView } from "./ui/WeekView.js";
import { Integrations } from "./ui/Integrations.js";
import { Intro } from "./ui/Intro.js";

const INTRO_KEY = "tuuraus-intro";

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
  const [state, dispatch, { mode, sync, send: sendMessage, deliver, erpBusy }] = useStore();
  const [selection, setSelection] = useState<Selection>(null);
  const [toast, setToast] = useState<"log" | "copied" | null>(null);
  const [conn, setConn] = useState<Connection>("ok");
  const [view, setView] = useState<"day" | "week" | "int">("day");
  const [erpConn, setErpConn] = useState<Connection>("ok");
  // First visit starts with the intro; afterwards straight to the planner. The logo brings it back.
  const [intro, setIntro] = useState(() => localStorage.getItem(INTRO_KEY) !== "seen");
  const startDemo = () => { localStorage.setItem(INTRO_KEY, "seen"); setIntro(false); window.scrollTo(0, 0); };

  // Every change waits in the outbox until the ERP has it; deliver as soon as something is waiting.
  useEffect(() => { void deliver(erpConn); }, [state.outbox, erpConn, erpBusy, deliver]);
  const [preview, setPreviewState] = useState<Preview | null>(null);
  const setPreview = useCallback((p: Preview | null) => setPreviewState(p), []);
  const { world, date, flow } = state;
  const sideRef = useRef<HTMLElement>(null);
  const lastLog = useRef(state.log[0]?.id ?? 0);


  // Esc closes the details and returns to the current step.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelection(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A new step always shows the step, not old details (adjusting state during render, as React recommends).
  const [shownStep, setShownStep] = useState(flow.step);
  if (shownStep !== flow.step) {
    setShownStep(flow.step);
    setSelection(null);
  }

  // On narrow screens the panel is below the timeline: bring it into view when something is picked.
  useEffect(() => {
    if (selection && window.matchMedia("(max-width: 960px)").matches) {
      sideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selection]);

  // Short confirmation after every action that writes to the log.
  // The saved state that arrives on load is not a new action, so it gets no toast.
  const loaded = useRef(false);
  useEffect(() => {
    if (mode === "connecting") return;
    const top = state.log[0];
    if (!loaded.current) { loaded.current = true; lastLog.current = top?.id ?? 0; return; }
    if (!top) { lastLog.current = 0; return; }
    if (top.id !== lastLog.current) {
      lastLog.current = top.id;
      setToast("log");
    }
  }, [state.log, mode]);
  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), state.undo ? 6500 : 4000);
    return () => clearTimeout(id);
  }, [toast, state.log, state.undo]);

  const openToday = world.visits.filter((v) => v.date === date && v.status === "avoin");
  const confirmPending = world.visits.filter((v) => v.needsCustomerConfirm).length;

  const send = (m: Message) => sendMessage(m, conn);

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
  const stepWeek = (dir: 1 | -1) => {
    let d = weekDays(date)[0];
    for (let i = 0; i < 7; i++) d = dir > 0 ? nextWorkingDay(d) : prevWorkingDay(d);
    return d < DEMO_TODAY ? DEMO_TODAY : d;
  };
  const openVisit = (id: string) => {
    const v = world.visits.find((x) => x.id === id);
    if (v && v.date !== date) dispatch({ type: "setDate", date: v.date });
    setSelection({ kind: "visit", id });
  };
  const showMessages = () => { setSelection(null); dispatch({ type: "flowGo", step: 4 }); };

  const toastText = toast === "copied" ? t.copied : toast === "log" && state.log[0] ? t.log(state.log[0].ev) : "";
  const lastKind = toast === "log" ? state.log[0]?.ev.k : undefined;
  const toastTone = lastKind === "smsRetry" || lastKind === "declined" || lastKind === "inUnclear" || lastKind === "inUnknown" || lastKind === "inAlready" || lastKind === "homeSick" || (lastKind === "feedback" && state.log[0]?.ev.k === "feedback" && !!state.log[0].ev.fix) ? "warn"
    : lastKind === "smsGaveUp" || lastKind === "erpFailed" ? "bad" : "good";
  const canUndo = toast === "log" && !!state.undo && lastKind !== "undone";
  const showPreview = visit?.status === "avoin" || (!selection && flow.step === 3);

  return (
    <div className="app">
      <header className="top glass">
        <h1 className="brand">
          <button type="button" className="brand-btn" title={t.introOpen} onClick={() => { setIntro(true); window.scrollTo(0, 0); }}>
            <Logo size={30} /><span className="brand-name">Tuuraus</span>
          </button>
        </h1>
        {intro ? <span /> : <Stepper state={state} dispatch={dispatch} />}
        <div className="top-actions">
          {mode !== "connecting" && (
            <span className={`sync ${sync === "error" ? "err" : mode === "server" ? (sync === "saving" ? "busy" : "ok") : "off"}`}
              role="status" title={sync === "error" ? t.syncError : mode === "server" ? (sync === "saving" ? t.syncSaving : t.syncServer) : t.syncLocal}>
              <span className="sr-only">{sync === "error" ? t.syncError : mode === "server" ? t.syncServer : t.syncLocal}</span>
            </span>
          )}
          <SettingsMenu lang={lang} setLang={setLang} theme={theme} toggleTheme={toggleTheme}
            onReset={() => { if (confirm(t.resetConfirm)) { dispatch({ type: "reset" }); setSelection(null); } }} />
        </div>
      </header>

      {intro ? <Intro onStart={startDemo} /> : <>
      <div className="daybar">
        {view === "int" ? <h2 className="day">{t.viewInt}</h2> : <div className="daynav">
          <button type="button" className="btn ghost icon-btn" onClick={() => go(view === "week" ? stepWeek(-1) : prevWorkingDay(date))} disabled={date <= DEMO_TODAY || (view === "week" && weekDays(date)[0] <= DEMO_TODAY)} aria-label={t.prevDay}><Icon name="left" size={18} /></button>
          <h2 className="day">{view === "week" ? `${t.date(weekDays(date)[0])}–${t.date(weekDays(date)[4])}` : `${t.date(date)} 2026`}</h2>
          <button type="button" className="btn ghost icon-btn" onClick={() => go(view === "week" ? stepWeek(1) : nextWorkingDay(date))} aria-label={t.nextDay}><Icon name="right" size={18} /></button>
          {date !== DEMO_TODAY && <button type="button" className="link" onClick={() => go(DEMO_TODAY)}>{t.toDemoDay}</button>}
        </div>}
        <div className="day-actions">
          <Segmented ariaLabel={`${t.viewDay} / ${t.viewWeek}`} value={view} onChange={setView}
            options={[{ value: "day", label: t.viewDay }, { value: "week", label: t.viewWeek }, { value: "int", label: t.viewInt }]} />
          <ul className="kpis" role="status">
            {openToday.length > 0
              ? <li className="kpi bad" title={t.openCount(openToday.length)}><b>{openToday.length}</b>{t.kpiOpen}</li>
              : <li className="kpi ok" title={t.allCovered}><Icon name="check" size={14} />{t.kpiAllCovered}</li>}
            {confirmPending > 0 && <li className="kpi warn" title={t.confirmPending(confirmPending)}><b>{confirmPending}</b>{t.kpiWaiting}</li>}
          </ul>
        </div>
      </div>

      {state.error && (
        <div className="alert" role="alert">
          <span>{t.error(state.error)}</span>
          <button type="button" className="btn ghost icon-btn" aria-label={t.dismiss} onClick={() => dispatch({ type: "clearError" })}><Icon name="x" size={16} /></button>
        </div>
      )}

      <main className={`grid${view === "int" ? " int-first" : ""}`}>
        <section className="surface glass tl-card">
          {view === "int"
            ? <Integrations state={state} erpConn={erpConn} setErpConn={setErpConn} busy={erpBusy} onRetry={() => dispatch({ type: "outboxRetry" })} />
            : view === "week"
            ? <WeekView world={world} date={date} onOpenDay={(d) => { go(d); setView("day"); }} />
            : <Timeline world={world} date={date} selection={selection} onSelect={setSelection} preview={showPreview ? preview : null} />}
        </section>

        <aside className="surface glass side" ref={sideRef} aria-label={t.details}>
          {selection && (
            <button type="button" className="link back" onClick={() => setSelection(null)}><Icon name="left" size={14} />{t.backToStep(flow.step)}</button>
          )}
          <div key={selection ? selection.kind + selection.id : `step${flow.step}`} className="swap">
            {visit ? (
              <VisitPanel key={visit.id + visit.status} world={world} weights={state.weights} visit={visit} dispatch={dispatch}
                onOpenCleaner={(id) => setSelection({ kind: "cleaner", id })} onShowMessages={showMessages} onPreview={setPreview} onOpenVisit={openVisit} />
            ) : cleaner ? (
              <CleanerPanel world={world} cleaner={cleaner} date={date} dispatch={dispatch} onOpenVisit={openVisit} />
            ) : (
              <StepPanel state={state} dispatch={dispatch} onPreview={setPreview} onOpenVisit={openVisit} onShowMessages={showMessages}
                conn={conn} setConn={setConn} send={send} onCopied={() => setToast("copied")} onReport={downloadReport} />
            )}
          </div>
        </aside>
      </main>

      <footer>{t.footerShort}</footer>
      </>}

      <div className={`toast t-${toastTone}${toast ? " show" : ""}`} role="status" aria-live="polite">
        {toastText && <><Icon name={toastTone === "good" ? "checkCircle" : "alertCircle"} size={17} /><span>{toastText}</span></>}
        {canUndo && <button type="button" className="toast-action" onClick={() => { dispatch({ type: "undo" }); setSelection(null); }}>{t.undoAction}</button>}
      </div>
    </div>
  );
}
