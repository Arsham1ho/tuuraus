import { useCallback, useEffect, useRef, useState } from "react";
import { DEMO_TODAY } from "./data/seed";
import { dayReportCsv } from "./domain/report";
import { isAbsent } from "./domain/substitutes";
import { nextWorkingDay, prevWorkingDay } from "./domain/time";
import { I18nProvider, useT, type Lang } from "./i18n";
import { gateway, sendWithRetry, type Connection } from "./integrations/sms";
import { useStore, type Message } from "./state/store";
import { CleanerPanel } from "./ui/CleanerPanel";
import { StepPanel, Stepper } from "./ui/Flow";
import { Icon } from "./ui/Icon";
import { Logo } from "./ui/Logo";
import { Messages } from "./ui/Messages";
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
  const [toast, setToast] = useState<"log" | "copied" | null>(null);
  const [conn, setConn] = useState<Connection>(gateway.connection);
  const [preview, setPreviewState] = useState<Preview | null>(null);
  const setPreview = useCallback((p: Preview | null) => setPreviewState(p), []);
  const { world, date, flow } = state;
  const sideRef = useRef<HTMLElement>(null);
  const activityRef = useRef<HTMLElement>(null);
  const lastLog = useRef(state.log[0]?.id ?? 0);

  useEffect(() => { gateway.connection = conn; }, [conn]);

  // Esc closes the details and returns to the current step.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setSelection(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // A new step always shows the step, not old details.
  useEffect(() => { setSelection(null); }, [flow.step]);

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
  }, [toast, state.log, state.undo]);

  const openToday = world.visits.filter((v) => v.date === date && v.status === "avoin");
  const confirmPending = world.visits.filter((v) => v.needsCustomerConfirm).length;
  const working = world.cleaners.filter((c) => !isAbsent(world, c.id, date)).length;
  const unsent = state.messages.filter((m) => m.status !== "sent").length;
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

  const toastText = toast === "copied" ? t.copied : toast === "log" && state.log[0] ? t.log(state.log[0].ev) : "";
  const lastKind = toast === "log" ? state.log[0]?.ev.k : undefined;
  const toastTone = lastKind === "smsRetry" || lastKind === "declined" ? "warn" : lastKind === "smsGaveUp" ? "bad" : "good";
  const canUndo = toast === "log" && !!state.undo && lastKind !== "undone";
  const showPreview = visit?.status === "avoin" || (!selection && flow.step === 3);

  return (
    <div className="app">
      <header className="top glass">
        <div className="brand" title={t.subtitle}>
          <Logo size={30} />
          <h1>Tuuraus</h1>
        </div>
        <Stepper state={state} dispatch={dispatch} />
        <div className="top-actions">
          <Segmented ariaLabel="Kieli / Language" value={lang} onChange={setLang}
            options={[{ value: "fi", label: "FI" }, { value: "en", label: "EN" }]} />
          <button type="button" className="btn ghost icon-btn" onClick={toggleTheme} aria-label={theme === "dark" ? t.themeLight : t.themeDark} title={theme === "dark" ? t.themeLight : t.themeDark}>
            <Icon name={theme === "dark" ? "sun" : "moon"} size={17} />
          </button>
          <button type="button" className="btn ghost icon-btn" aria-label={t.reset} title={t.reset} onClick={() => { if (confirm(t.resetConfirm)) { dispatch({ type: "reset" }); setSelection(null); } }}>
            <Icon name="reset" size={17} />
          </button>
        </div>
      </header>


      <div className="daybar">
        <div className="daynav">
          <button type="button" className="btn ghost icon-btn" onClick={() => go(prevWorkingDay(date))} disabled={date <= DEMO_TODAY} aria-label={t.prevDay}><Icon name="left" size={18} /></button>
          <h2 className="day">{t.date(date)} 2026</h2>
          <button type="button" className="btn ghost icon-btn" onClick={() => go(nextWorkingDay(date))} aria-label={t.nextDay}><Icon name="right" size={18} /></button>
          {date !== DEMO_TODAY && <button type="button" className="link" onClick={() => go(DEMO_TODAY)}>{t.toDemoDay}</button>}
        </div>
        <div className="day-actions">
          <ul className="kpis" role="status">
            {openToday.length > 0
              ? <li className="kpi bad" title={t.openCount(openToday.length)}><b>{openToday.length}</b>{t.kpiOpen}</li>
              : <li className="kpi ok" title={t.allCovered}><Icon name="check" size={14} />{t.kpiAllCovered}</li>}
            {confirmPending > 0 && <li className="kpi warn" title={t.confirmPending(confirmPending)}><b>{confirmPending}</b>{t.kpiWaiting}</li>}
            <li className="kpi" title={t.working(working, world.cleaners.length)}><b>{working}/{world.cleaners.length}</b>{t.kpiWorking}</li>
            {dayCost > 0 && <li className="kpi" title={t.costNote}><b>{t.eur(dayCost)}</b>{t.kpiCost}</li>}
          </ul>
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
          <Timeline world={world} date={date} selection={selection} onSelect={setSelection} preview={showPreview ? preview : null} />
          <p className="legend">
            <span><i className="sw s-kotisiivous" />{t.service("kotisiivous")}</span>
            <span><i className="sw s-ikkunanpesu" />{t.service("ikkunanpesu")}</span>
            <span><i className="sw s-muuttosiivous" />{t.service("muuttosiivous")}</span>
            <span><i className="sw open" />{t.noCleaner}</span>
          </p>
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

      <section className="surface glass activity" ref={activityRef}>
        <div className="activity-head">
          <Segmented ariaLabel={t.tabsLabel} value={tab} onChange={setTab} options={[
            { value: "msg", label: <>{t.messages}{unsent > 0 && <span className="count">{unsent}</span>}</> },
            { value: "log", label: <>{t.logTab}{state.log.length > 0 && <span className="count n">{state.log.length}</span>}</> },
          ]} />
        </div>
        {tab === "msg" ? (
          <Messages messages={state.messages} conn={conn} setConn={setConn} send={send} onCopied={() => setToast("copied")} emptyText={t.messagesEmpty} />
        ) : state.log.length === 0 ? <p className="muted pad">{t.logEmpty}</p> : (
          <ol className="log">{state.log.map((l) => <li key={l.id}><time>{l.at}</time><span>{t.log(l.ev)}</span></li>)}</ol>
        )}
      </section>

      <footer>{t.footerShort}</footer>

      <div className={`toast t-${toastTone}${toast ? " show" : ""}`} role="status" aria-live="polite">
        {toastText && <><Icon name={toastTone === "good" ? "checkCircle" : "alertCircle"} size={17} /><span>{toastText}</span></>}
        {canUndo && <button type="button" className="toast-action" onClick={() => { dispatch({ type: "undo" }); setSelection(null); }}>{t.undoAction}</button>}
      </div>
    </div>
  );
}
