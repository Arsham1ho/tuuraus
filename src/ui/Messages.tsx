import type { Connection } from "../integrations/sms.js";
import { useT } from "../i18n.js";
import type { Message } from "../state/store.js";
import { Avatar } from "./Avatar.js";

interface Props {
  messages: Message[];
  conn: Connection;
  setConn: (c: Connection) => void;
  send: (m: Message) => void;
  onCopied: () => void;
  emptyText: string;
}

/** Message drafts with the simulated connection switch, send, retry and copy. */
export function Messages({ messages, conn, setConn, send, emptyText }: Props) {
  const t = useT();
  const sendable = messages.filter((m) => m.status === "draft" || m.status === "failed");
  if (messages.length === 0) return <p className="muted pad">{emptyText}</p>;
  return (
    <>
      {sendable.length > 0 && <button type="button" className="btn primary send-all" onClick={() => sendable.forEach(send)}>{t.sendN(sendable.length)}</button>}
      <details className="disclosure conn-test">
        <summary>{t.connection}</summary>
        <div className="conn">
          <label htmlFor="conn" className="sr-only">{t.connection}</label>
          <select id="conn" className="conn-select" value={conn} onChange={(e) => setConn(e.target.value as Connection)} title={t.connHint}>
            <option value="ok">{t.conn.ok}</option>
            <option value="flaky">{t.conn.flaky}</option>
            <option value="down">{t.conn.down}</option>
          </select>
        </div>
      </details>

      <ul className="msgs">
        {messages.map((m) => {
          const text = t.message(m.data, m.link ? `${location.origin}/v/${m.link}` : undefined);
          const busy = m.status === "sending";
          return (
            <li key={m.id} className={`msg st-${m.status}`} aria-busy={busy}>
              <div className="msg-head">
                <span className="msg-to"><Avatar name={m.data.customer} size={28} home />{m.data.customer}<span className="muted"> · {t.sms}</span></span>
                <span className={`msg-state ${m.status}`}>
                  {busy && <span className="spinner" aria-hidden="true" />}
                  {m.status === "draft" ? t.draft : busy ? t.sending(m.attempts) : m.status === "sent" ? t.sent : t.failed}
                </span>
              </div>
              <p className="bubble">{text}</p>
              {m.link && (
                <div className="msg-link">
                  <a className="link" href={`/v/${m.link}`} target="_blank" rel="noopener">{t.customerView}</a>
                  {m.reply && m.reply !== "rated" && <span className={`chip reply-${m.reply}`}>{m.reply === "accepted" ? t.cpAccept : m.reply === "declined" ? t.cpDecline : t.replyHomeSick}</span>}
                </div>
              )}
              {m.status === "failed" && (
                <div className="actions">
                  <button type="button" className="btn danger-outline sm" onClick={() => send(m)}>{t.tryAgain}</button>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
