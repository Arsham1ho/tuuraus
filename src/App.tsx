import { useEffect, useRef, useState } from "react";
import { DEMO_TODAY } from "./data/seed";
import { isAbsent } from "./domain/substitutes";
import { nextWorkingDay, prevWorkingDay } from "./domain/time";
import { I18nProvider, useT, type Lang } from "./i18n";
import { useStore } from "./state/store";
import { CleanerPanel } from "./ui/CleanerPanel";
import { Avatar, Icon } from "./ui/Icon";
import { Timeline, type Selection } from "./ui/Timeline";
import { VisitPanel } from "./ui/VisitPanel";

const LANG_KEY = "tuuraus-lang";

export default function App() {
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === "en" ? "en" : "fi"));
  useEffect(() => {
    localStorage.setItem(LANG_KEY, lang);
    document.documentElement.lang = lang;
  }, [lang]);
  return (
    <I18nProvider lang={lang}>
      <Planner lang={lang} setLang={setLang} />
    </I18nProvider>
  );
}

function Planner({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const t = useT();
  const [state, dispatch] = useStore();
  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<"msg" | "log">("msg");
  const [guideOpen, setGuideOpen] = useState(true);
  const [toast, setToast] = useState<"log" | "copied" | null>(null);
  const { world, date } = state;
  const sideRef = useRef<HTMLElement>(null);
  const activityRef = useRef<HTMLElement>(null);
  const lastLog = useRef(state.log[0]?.id ?? 0);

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
    const id = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(id);
  }, [toast, state.log]);

  const openAll = world.visits.filter((v) => v.status === "avoin").sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const openToday = openAll.filter((v) => v.date === date);
  const unsent = state.messages.filter((m) => !m.sent).length;
  const confirmPending = world.visits.filter((v) => v.needsCustomerConfirm).length;
  const working = world.cleaners.filter((c) => !isAbsent(world, c.id, date)).length;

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
    { done: state.messages.some((m) => m.sent), go: showMessages },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  const nextStep = steps.findIndex((s) => !s.done);
  const toastText = toast === "copied" ? t.copied : toast === "log" && state.log[0] ? t.log(state.log[0].ev) : "";

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <span className="logo" aria-hidden="true"><Icon name="calendar" size={18} /></span>
          <div>
            <h1>Tuuraus</h1>
            <p>{t.subtitle}</p>
          </div>
          <span className="demo-tag">{t.demo}</span>
        </div>
        <div className="top-actions">
          <div className="lang" role="group" aria-label="Kieli / Language">
            <button type="button" aria-pressed={lang === "fi"} onClick={() => setLang("fi")} lang="fi">FI</button>
            <button type="button" aria-pressed={lang === "en"} onClick={() => setLang("en")} lang="en">EN</button>
          </div>
          <button type="button" className="btn ghost" onClick={() => { if (confirm(t.resetConfirm)) { dispatch({ type: "reset" }); setSelection(null); } }}>
            <Icon name="reset" size={16} />{t.reset}
          </button>
        </div>
      </header>

      <section className={`guide${guideOpen ? "" : " closed"}`} aria-label={t.guideTitle}>
        <div className="guide-head">
          <div>
            <h2>{t.guideTitle}</h2>
            <p>{doneCount === steps.length ? t.guideDone : t.guideProgress(doneCount, steps.length)}</p>
          </div>
          <div className="guide-progress" aria-hidden="true"><span style={{ width: `${(doneCount / steps.length) * 100}%` }} /></div>
          <button type="button" className="btn ghost icon-btn" onClick={() => setGuideOpen(!guideOpen)} aria-expanded={guideOpen} aria-label={guideOpen ? t.guideHide : t.guideShow}>
            <Icon name={guideOpen ? "x" : "list"} size={16} />
          </button>
        </div>
        {guideOpen && (
          <ol className="steps">
            {steps.map((s, i) => {
              const [pre, bold, post] = t.steps[i];
              return (
                <li key={i} className={s.done ? "done" : i === nextStep ? "next" : ""}>
                  <span className="step-dot">{s.done ? <Icon name="check" size={13} /> : i + 1}</span>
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
        <div className="summary" role="status">
          {openToday.length > 0
            ? <span className="pill bad"><Icon name="alert" size={14} />{t.openCount(openToday.length)}</span>
            : <span className="pill ok"><Icon name="check" size={14} />{t.allCovered}</span>}
          {confirmPending > 0 && <span className="pill warn"><Icon name="clock" size={14} />{t.confirmPending(confirmPending)}</span>}
          <span className="pill quiet"><Icon name="user" size={14} />{t.working(working, world.cleaners.length)}</span>
          {openToday.length > 1 && (
            <button type="button" className="btn primary sm" title={t.autoFillHint} onClick={() => { dispatch({ type: "autoAssign", date }); setSelection(null); }}>
              {t.autoFill}
            </button>
          )}
        </div>
      </div>

      {state.error && (
        <div className="alert" role="alert">
          <Icon name="alert" size={18} />
          <span>{t.error(state.error)}</span>
          <button type="button" className="btn ghost icon-btn" aria-label={t.dismiss} onClick={() => dispatch({ type: "clearError" })}><Icon name="x" size={16} /></button>
        </div>
      )}

      <main className="grid">
        <section className="surface tl-card">
          <Timeline world={world} date={date} selection={selection} onSelect={setSelection} />
          <p className="legend">
            <span><i className="sw s-kotisiivous" />{t.service("kotisiivous")}</span>
            <span><i className="sw s-ikkunanpesu" />{t.service("ikkunanpesu")}</span>
            <span><i className="sw s-muuttosiivous" />{t.service("muuttosiivous")}</span>
            <span><i className="sw open" />{t.noCleaner}</span>
          </p>
        </section>

        <aside className="surface side" ref={sideRef} aria-label={t.details}>
          {selection && (
            <button type="button" className="link back" onClick={() => setSelection(null)}><Icon name="left" size={14} />{t.queue}</button>
          )}
          {visit ? (
            <VisitPanel key={visit.id + visit.status} world={world} weights={state.weights} visit={visit} dispatch={dispatch}
              onOpenCleaner={(id) => setSelection({ kind: "cleaner", id })} onShowMessages={showMessages} />
          ) : cleaner ? (
            <CleanerPanel key={cleaner.id} world={world} cleaner={cleaner} date={date} dispatch={dispatch} onOpenVisit={openVisit} />
          ) : (
            <div className="panel">
              <header className="p-head">
                <h2>{t.queue}</h2>
                <p className="p-sub">{openAll.length ? t.queueSub(openAll.length) : t.queueNone}</p>
              </header>
              {openToday.length > 1 && (
                <div className="autofill">
                  <button type="button" className="btn primary block-btn" onClick={() => dispatch({ type: "autoAssign", date })}>{t.autoFill}</button>
                  <p className="hint">{t.autoFillHint}</p>
                </div>
              )}
              {openAll.length === 0 ? (
                <div className="empty">
                  <span className="empty-icon"><Icon name="check" size={20} /></span>
                  <p>{t.allDone}</p>
                  <p className="muted">{t.emptyHelp}</p>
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
                          <Icon name="right" size={16} className="chev" />
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </aside>
      </main>

      <section className="surface activity" ref={activityRef}>
        <div className="tabs" role="tablist" aria-label={t.tabsLabel}>
          <button type="button" role="tab" aria-selected={tab === "msg"} className={tab === "msg" ? "on" : ""} onClick={() => setTab("msg")}>
            <Icon name="message" size={16} />{t.messages}{unsent > 0 && <span className="count">{unsent}</span>}
          </button>
          <button type="button" role="tab" aria-selected={tab === "log"} className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>
            <Icon name="list" size={16} />{t.logTab}{state.log.length > 0 && <span className="count n">{state.log.length}</span>}
          </button>
        </div>
        {tab === "msg" ? (
          state.messages.length === 0 ? <p className="muted pad">{t.messagesEmpty}</p> : (
            <ul className="msgs">
              {state.messages.map((m) => {
                const text = t.message(m.data);
                return (
                  <li key={m.id} className={m.sent ? "sent" : ""}>
                    <div className="msg-head">
                      <span className="msg-to"><Avatar id={m.visitId} name={m.data.customer} size={26} />{m.data.customer}<span className="muted">· {t.sms}</span></span>
                      {m.sent ? <span className="badge t-good"><Icon name="check" size={12} />{t.sent}</span> : <span className="badge t-neutral">{t.draft}</span>}
                    </div>
                    <p className="bubble">{text}</p>
                    {!m.sent && (
                      <div className="actions">
                        <button type="button" className="btn ghost" onClick={() => { navigator.clipboard?.writeText(text); setToast("copied"); }}><Icon name="copy" size={15} />{t.copy}</button>
                        <button type="button" className="btn secondary" onClick={() => dispatch({ type: "messageSent", id: m.id })}><Icon name="send" size={15} />{t.markSent}</button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )
        ) : state.log.length === 0 ? <p className="muted pad">{t.logEmpty}</p> : (
          <ol className="log">{state.log.map((l) => <li key={l.id}><time>{l.at}</time><span>{t.log(l.ev)}</span></li>)}</ol>
        )}
      </section>

      <footer>{t.footer}</footer>

      <div className={`toast${toast ? " show" : ""}`} role="status" aria-live="polite">
        {toastText && <><Icon name="check" size={16} /><span>{toastText}</span></>}
      </div>
    </div>
  );
}
