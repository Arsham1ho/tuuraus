import { useEffect, useState } from "react";
import { AREAS, type Area } from "../domain/types.js";
import { I18nProvider, useT, type Lang } from "../i18n.js";
import { linkApi, LinkError } from "../state/api.js";
import { linkAction, linkView, type LinkAnswer, type LinkView } from "../state/links.js";
import { KEY, loadLocal, localReduce } from "../state/store.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";
import { Logo } from "./Logo.js";

/** The page a customer opens from a text message: confirm a new time, move the visit for illness, or rate it. */
export function CustomerPage({ token }: { token: string }) {
  const lang: Lang = localStorage.getItem("tuuraus-lang") === "en" ? "en" : "fi";
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <I18nProvider lang={lang}><Customer token={token} /></I18nProvider>;
}

type View = LinkView | "missing" | undefined;

/** The browser-only demo keeps everything in this browser; a "local-" token reads and writes there. */
function answerLocal(token: string, answer: LinkAnswer): LinkView | null {
  const s = loadLocal();
  const action = linkAction(s, token, answer);
  if (action === "missing") return null;
  if (action === "conflict") return linkView(s, token);
  const next = localReduce(s, action);
  localStorage.setItem(KEY, JSON.stringify({ ...next, undo: undefined }));
  return linkView(next, token);
}

function Customer({ token }: { token: string }) {
  const t = useT();
  const local = token.startsWith("local-");
  const [view, setView] = useState<View>(() => (local ? linkView(loadLocal(), token) ?? "missing" : undefined));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);

  useEffect(() => {
    document.title = t.cpAccept === "Sopii" ? "Käyntisi" : "Your visit";
    if (local) return;
    let alive = true;
    linkApi(token).then((v) => alive && setView(v), () => alive && setView("missing"));
    return () => { alive = false; };
  }, [token, local, t]);

  const answer = async (a: LinkAnswer) => {
    setBusy(true);
    setError(false);
    try {
      setView((local ? answerLocal(token, a) : await linkApi(token, a)) ?? "missing");
    } catch (e) {
      // Already answered elsewhere: show the current state instead of an error.
      if (e instanceof LinkError && e.status === 409) setView(await linkApi(token).catch(() => "missing" as const));
      else setError(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="cp">
      <main className="cp-card glass">
        <header className="cp-brand"><Logo size={26} /><span>Tuuraus</span></header>
        {view === undefined ? <p className="muted">{t.cpLoading}</p> : view === "missing" ? (
          <Done tone="closed" text={t.cpNotFound} />
        ) : view.kind === "feedback" ? (
          <Survey view={view} busy={busy} onSend={answer} />
        ) : (
          <Visit view={view} busy={busy} onAnswer={answer} />
        )}
        {error && <p className="cp-err" role="alert">{t.cpError}</p>}
      </main>
      <footer>{t.cpFooter}</footer>
    </div>
  );
}

function Done({ tone, text }: { tone: string; text: string }) {
  return (
    <div className={`cp-done ${tone}`} role="status">
      <Icon name={tone === "accepted" || tone === "rated" ? "checkCircle" : "alertCircle"} size={20} />
      <p>{text}</p>
    </div>
  );
}

function VisitCard({ view, showWas }: { view: LinkView; showWas: boolean }) {
  const t = useT();
  return (
    <div className="cp-visit">
      <div className="cp-when">
        <span className="cp-date">{t.date(view.date)}</span>
        <span className="cp-time">{t.time(view.start)}–{t.time(view.start + view.durationMin)}</span>
      </div>
      {showWas && <p className="muted cp-was">{t.cpWas(t.date(view.originalDate), t.time(view.originalStart))}</p>}
      <div className="cp-who">
        <Avatar name={view.cleaner} size={44} />
        <div><b>{view.cleaner}</b><span className="muted">{view.knows > 0 ? t.cpKnows(view.knows) : t.cpNewCleaner}</span></div>
      </div>
      <span className="chip">{t.service(view.service)}</span>
    </div>
  );
}

/** A changed visit: confirm it, and (until the day) move it if someone at home is ill. */
function Visit({ view, busy, onAnswer }: { view: LinkView; busy: boolean; onAnswer: (a: LinkAnswer) => void }) {
  const t = useT();
  const [asking, setAsking] = useState(false);
  const lead = view.kind === "homeSick" ? t.cpLeadHomeSick : view.kind === "sub" ? t.cpLeadSub : t.cpLeadResched;
  const moved = view.date !== view.originalDate || view.start !== view.originalStart;
  return (
    <>
      <h1>{t.cpHello(view.customer)}</h1>
      <p className="cp-lead">{lead}</p>
      <VisitCard view={view} showWas={moved} />
      {view.state === "waiting" ? (
        <div className="cp-actions">
          <button type="button" className="btn primary" disabled={busy} onClick={() => onAnswer("accept")}>{t.cpAccept}</button>
          <button type="button" className="btn secondary" disabled={busy} onClick={() => onAnswer("decline")}>{t.cpDecline}</button>
        </div>
      ) : (
        <Done tone={view.state} text={view.state === "accepted" ? t.cpAccepted : view.state === "declined" ? t.cpDeclined : view.state === "info" ? t.cpInfo : t.cpClosed} />
      )}
      {view.canReportSick && (
        <section className="cp-sick" aria-labelledby="cp-sick-h">
          <h2 id="cp-sick-h">{t.cpSickTitle}</h2>
          <p className="muted">{t.cpSickText}</p>
          {asking ? (
            <div className="cp-ask">
              <p>{t.cpSickAsk}</p>
              <div className="cp-actions">
                <button type="button" className="btn primary" disabled={busy} onClick={() => { setAsking(false); onAnswer("homeSick"); }}>{t.cpSickYes}</button>
                <button type="button" className="btn ghost" onClick={() => setAsking(false)}>{t.cpCancel}</button>
              </div>
            </div>
          ) : (
            <button type="button" className="btn secondary" onClick={() => setAsking(true)}>{t.cpSickBtn}</button>
          )}
        </section>
      )}
    </>
  );
}

/** Quality survey after the visit. Anything left undone books a free fix visit at once. */
function Survey({ view, busy, onSend }: { view: LinkView; busy: boolean; onSend: (a: LinkAnswer) => void }) {
  const t = useT();
  const [rating, setRating] = useState(0);
  const [missed, setMissed] = useState<Area[]>([]);
  const [comment, setComment] = useState("");
  const toggle = (a: Area) => setMissed((m) => (m.includes(a) ? m.filter((x) => x !== a) : [...m, a]));
  const deadline = view.deadline ? new Date(view.deadline) : null;
  const dl = deadline ? deadline.toLocaleString("sv-SE", { timeZone: "Europe/Helsinki" }) : "";

  return (
    <>
      <h1>{t.cpFbTitle}</h1>
      <p className="cp-lead">{t.cpFbLead(view.cleaner, t.date(view.date))}</p>
      {view.state === "waiting" ? (
        <form className="cp-form" onSubmit={(e) => { e.preventDefault(); if (rating) onSend({ rating, missed, ...(comment.trim() ? { comment: comment.trim() } : {}) }); }}>
          <fieldset>
            <legend>{t.cpFbRating}</legend>
            <div className="stars" role="radiogroup" aria-label={t.cpFbRating}>
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={t.cpFbStar(n)}
                  className={`star${n <= rating ? " on" : ""}`} onClick={() => setRating(n)}>
                  <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path d="m12 3.2 2.7 5.5 6 .9-4.35 4.2 1 6-5.35-2.8-5.35 2.8 1-6L3.3 9.6l6-.9z" /></svg>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>{t.cpFbMissed}</legend>
            <div className="cp-areas">
              {AREAS.map((a) => (
                <button key={a} type="button" className={`chip-btn${missed.includes(a) ? " on" : ""}`} aria-pressed={missed.includes(a)} onClick={() => toggle(a)}>{t.cpAreas[a]}</button>
              ))}
            </div>
          </fieldset>
          <label className="cp-comment">
            <span>{t.cpFbComment}</span>
            <textarea rows={3} maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} />
          </label>
          {deadline && <p className="hint">{t.cpFbDeadline(t.date(dl.slice(0, 10)), dl.slice(11, 16).replace(":", "."))}</p>}
          <button type="submit" className="btn primary" disabled={busy || !rating}>{t.cpFbSend}</button>
        </form>
      ) : view.state === "rated" ? (
        <>
          <Done tone="rated" text={t.cpFbThanks} />
          {view.fix ? <p className="cp-fix">{t.cpFbFix(t.date(view.fix.date), t.time(view.fix.start), view.fix.cleaner)}</p> : <p className="muted">{t.cpFbGood}</p>}
        </>
      ) : (
        <Done tone="closed" text={t.cpFbClosed} />
      )}
    </>
  );
}
