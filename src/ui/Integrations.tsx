import type { OutboxEvent } from "../integrations/outbox.js";
import type { Connection } from "../integrations/sms.js";
import { useT } from "../i18n.js";
import type { State } from "../state/store.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";
import { Logo } from "./Logo.js";
import { Segmented } from "./Segmented.js";

/**
 * What goes in and out of the planner: texts from cleaners, events to the ERP,
 * messages to customers. Everything here is simulated, but it behaves like the
 * real thing: retries, a failed queue and idempotent delivery.
 */
export function Integrations({ state, erpConn, setErpConn, busy, onRetry }: {
  state: State;
  erpConn: Connection;
  setErpConn: (c: Connection) => void;
  busy: boolean;
  onRetry: () => void;
}) {
  const t = useT();
  const { outbox, inbox, messages, world } = state;
  const n = (s: OutboxEvent["status"]) => outbox.filter((e) => e.status === s).length;
  const delivered = n("delivered"), pending = n("pending"), failed = n("failed");
  const sent = messages.filter((m) => m.status === "sent").length;
  const answered = messages.filter((m) => m.reply).length;
  const cleanerName = (id: string | null) => world.cleaners.find((c) => c.id === id)?.name;
  const who = (e: OutboxEvent) => {
    if (e.type.startsWith("absence")) return cleanerName(e.ref) ?? e.ref;
    const v = world.visits.find((x) => x.id === e.ref);
    return world.customers.find((c) => c.id === v?.customerId)?.name ?? e.ref;
  };
  const status = (e: OutboxEvent) => (e.status === "delivered" ? t.intDelivered : e.status === "pending" ? t.intPending : t.intFailed);

  return (
    <div className="int">
      <ol className="int-map" aria-label={t.viewInt}>
        <li className="node">
          <span className="n-icon"><Icon name="sms" size={18} /></span>
          <b>{t.intSms}</b>
          <span><em>{inbox.length}</em> {t.intReceived}</span>
        </li>
        <li className={`wire${inbox.length ? " live" : ""}`} aria-hidden="true" />
        <li className="node core"><Logo size={30} /><b>{t.intApp}</b></li>
        <li className="outs">
          <ol>
            <li className={`wire${busy ? " live" : ""}${failed ? " bad" : ""}`} aria-hidden="true" />
            <li className={`node${failed ? " bad" : ""}`}>
              <span className="n-icon"><Icon name="db" size={18} /></span>
              <b>{t.intErp}</b>
              <span><em>{delivered}</em> {t.intDelivered}{pending > 0 && <> · <em>{pending}</em> {t.intPending}</>}{failed > 0 && <> · <em className="t-bad">{failed}</em> {t.intFailed}</>}</span>
            </li>
            <li className={`wire${sent ? " live" : ""}`} aria-hidden="true" />
            <li className="node">
              <span className="n-icon"><Icon name="users" size={18} /></span>
              <b>{t.intCustomer}</b>
              <span><em>{sent}</em> {t.intSent} · <em>{answered}</em> {t.intAnswered}</span>
            </li>
          </ol>
        </li>
      </ol>

      <div className="int-bar">
        <div className="conn">
          <span className="conn-label">{t.erpConn}</span>
          <Segmented ariaLabel={t.erpConn} value={erpConn} onChange={setErpConn}
            options={(["ok", "flaky", "down"] as const).map((c) => ({ value: c, label: t.connShort[c] }))} />
        </div>
        {failed > 0 && <button type="button" className="btn primary" onClick={onRetry}>{t.intRetryAll(failed)}</button>}
        <a className="link" href="/openapi.yaml" target="_blank" rel="noopener">{t.intApi}</a>
      </div>

      <div className="int-cols">
        <section aria-labelledby="ev-h">
          <h3 id="ev-h">{t.intEvents}</h3>
          {outbox.length === 0 ? <p className="empty-ill"><Icon name="db" size={22} /><span>{t.intNone}</span></p> : (
            <ol className="ev-list">
              {outbox.slice(0, 40).map((e) => (
                <li key={e.id} className={`ev ev-${e.status}`}>
                  <time>{e.at}</time>
                  <code>{e.type}</code>
                  <span className="ev-who">{who(e)}</span>
                  <span className="ev-st">{status(e)}{e.attempts > 1 ? ` · ${t.attemptsN(e.attempts)}` : ""}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
        <section aria-labelledby="in-h">
          <h3 id="in-h">{t.intInbox}</h3>
          {inbox.length === 0 ? <p className="empty-ill"><Icon name="sms" size={22} /><span>{t.intInboxNone}</span></p> : (
            <ol className="in-list">
              {inbox.map((m) => {
                const name = cleanerName(m.cleanerId);
                const r = m.result;
                return (
                  <li key={m.id}>
                    <div className="in-head">
                      <span className="in-who"><Avatar name={name ?? "?"} size={26} />{name ?? m.from}</span>
                      <time>{m.at}</time>
                    </div>
                    <p className="bubble">{m.text}</p>
                    <div className="in-tags">
                      <span className={`chip in-${r.k}`}>{r.k === "sick" ? t.inResult.sick(r.assigned, r.opened) : t.inResult[r.k]}</span>
                      {m.by && <span className={`chip in-by ${m.by}`} title={t.readBy[m.by]}>{m.by === "ai" ? `AI · ${Math.round((m.confidence ?? 0) * 100)} %` : t.readByShort}</span>}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
