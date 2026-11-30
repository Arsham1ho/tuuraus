import { useEffect, useState } from "react";
import { I18nProvider, useT, type Lang } from "../i18n.js";
import { linkApi, LinkError } from "../state/api.js";
import { findLinked, linkView, type LinkView } from "../state/links.js";
import { KEY, loadLocal, localReduce } from "../state/store.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";
import { Logo } from "./Logo.js";

/** The page a customer opens from the text message: confirm the new time or ask for another. */
export function CustomerPage({ token }: { token: string }) {
  const lang: Lang = localStorage.getItem("tuuraus-lang") === "en" ? "en" : "fi";
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  return <I18nProvider lang={lang}><Customer token={token} /></I18nProvider>;
}

type View = LinkView | "missing" | undefined;

/** The browser-only demo keeps everything in this browser; a "local-" token reads and writes there. */
function answerLocal(token: string, accepted: boolean): LinkView | null {
  const s = loadLocal();
  const m = findLinked(s, token);
  if (!m || linkView(s, token)?.state !== "waiting") return linkView(s, token);
  const next = localReduce(s, { type: "customerReply", visitId: m.visitId, accepted });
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
    document.title = t.cpAccept === "Sopii" ? "Vahvista käynti" : "Confirm your visit";
    if (local) return;
    let alive = true;
    linkApi(token).then((v) => alive && setView(v), () => alive && setView("missing"));
    return () => { alive = false; };
  }, [token, local, t]);

  const answer = async (accepted: boolean) => {
    setBusy(true);
    setError(false);
    try {
      setView((local ? answerLocal(token, accepted) : await linkApi(token, accepted)) ?? "missing");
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
          <div className="cp-done closed"><Icon name="alertCircle" size={20} /><p>{t.cpNotFound}</p></div>
        ) : (
          <>
            <h1>{t.cpHello(view.customer)}</h1>
            <p className="cp-lead">{view.kind === "sub" ? t.cpLeadSub : t.cpLeadResched}</p>
            <div className="cp-visit">
              <div className="cp-when">
                <span className="cp-date">{t.date(view.date)}</span>
                <span className="cp-time">{t.time(view.start)}–{t.time(view.start + view.durationMin)}</span>
              </div>
              <p className="muted cp-was">{t.cpWas(t.date(view.originalDate), t.time(view.originalStart))}</p>
              <div className="cp-who">
                <Avatar name={view.cleaner} size={44} />
                <div><b>{view.cleaner}</b><span className="muted">{view.knows > 0 ? t.cpKnows(view.knows) : t.cpNewCleaner}</span></div>
              </div>
              <span className="chip">{t.service(view.service)}</span>
            </div>
            {view.state === "waiting" ? (
              <div className="cp-actions">
                <button type="button" className="btn primary" disabled={busy} onClick={() => answer(true)}>{t.cpAccept}</button>
                <button type="button" className="btn secondary" disabled={busy} onClick={() => answer(false)}>{t.cpDecline}</button>
              </div>
            ) : (
              <div className={`cp-done ${view.state}`} role="status">
                <Icon name={view.state === "accepted" ? "checkCircle" : "alertCircle"} size={20} />
                <p>{view.state === "accepted" ? t.cpAccepted : view.state === "declined" ? t.cpDeclined : t.cpClosed}</p>
              </div>
            )}
            {error && <p className="cp-err" role="alert">{t.cpError}</p>}
          </>
        )}
      </main>
      <footer>{t.cpFooter}</footer>
    </div>
  );
}
