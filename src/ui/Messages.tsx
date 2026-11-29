import type { Connection } from "../integrations/sms";
import { useT } from "../i18n";
import type { Message } from "../state/store";
import { Segmented } from "./Segmented";

interface Props {
  messages: Message[];
  conn: Connection;
  setConn: (c: Connection) => void;
  send: (m: Message) => void;
  onCopied: () => void;
  emptyText: string;
}

/** Message drafts with the simulated connection switch, send, retry and copy. */
export function Messages({ messages, conn, setConn, send, onCopied, emptyText }: Props) {
  const t = useT();
  const sendable = messages.filter((m) => m.status === "draft" || m.status === "failed");
  if (messages.length === 0) return <p className="muted pad">{emptyText}</p>;
  return (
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
        {messages.map((m) => {
          const text = t.message(m.data);
          const busy = m.status === "sending";
          return (
            <li key={m.id} className={`msg st-${m.status}`} aria-busy={busy}>
              <div className="msg-head">
                <span className="msg-to">{m.data.customer}<span className="muted"> · {t.sms}</span></span>
                <span className={`msg-state ${m.status}`}>
                  {busy && <span className="spinner" aria-hidden="true" />}
                  {m.status === "draft" ? t.draft : busy ? t.sending(m.attempts) : m.status === "sent" ? t.sent : t.failed}
                </span>
              </div>
              <p className="bubble">{text}</p>
              {m.status !== "sent" && (
                <div className="actions">
                  <button type="button" className="btn ghost" disabled={busy} onClick={() => { navigator.clipboard?.writeText(text); onCopied(); }}>{t.copy}</button>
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
  );
}
