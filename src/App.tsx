import { useEffect, useRef, useState } from "react";
import { DEMO_TODAY } from "./data/seed";
import { fmtDate, fmtTime, nextWorkingDay, prevWorkingDay } from "./domain/time";
import { useStore } from "./state/store";
import { CleanerPanel } from "./ui/CleanerPanel";
import { Timeline, type Selection } from "./ui/Timeline";
import { VisitPanel } from "./ui/VisitPanel";

export default function App() {
  const [state, dispatch] = useStore();
  const [selection, setSelection] = useState<Selection>(null);
  const [tab, setTab] = useState<"msg" | "log">("msg");
  const { world, date } = state;
  const sideRef = useRef<HTMLElement>(null);

  // On narrow screens the panel is below the timeline: bring it into view when something is picked.
  useEffect(() => {
    if (selection && window.matchMedia("(max-width: 960px)").matches) {
      sideRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [selection]);

  const openAll = world.visits.filter((v) => v.status === "avoin").sort((a, b) => a.date.localeCompare(b.date) || a.start - b.start);
  const openToday = openAll.filter((v) => v.date === date);
  const unsent = state.messages.filter((m) => !m.sent).length;
  const confirmPending = world.visits.filter((v) => v.needsCustomerConfirm).length;

  const visit = selection?.kind === "visit" ? world.visits.find((v) => v.id === selection.id) : undefined;
  const cleaner = selection?.kind === "cleaner" ? world.cleaners.find((c) => c.id === selection.id) : undefined;

  const go = (d: string) => { dispatch({ type: "setDate", date: d }); setSelection(null); };
  const openVisit = (id: string) => {
    const v = world.visits.find((x) => x.id === id);
    if (v && v.date !== date) dispatch({ type: "setDate", date: v.date });
    setSelection({ kind: "visit", id });
  };

  return (
    <div className="app">
      <header className="top">
        <div className="brand">
          <h1>Tuuraus</h1>
          <p>Tuuraajan haku, kun siivooja sairastuu · demo</p>
        </div>
        <div className="top-actions">
          <button type="button" className="btn ghost" onClick={() => { if (confirm("Palautetaanko esimerkkidata? Tehdyt muutokset poistuvat.")) { dispatch({ type: "reset" }); setSelection(null); } }}>
            Palauta esimerkkidata
          </button>
        </div>
      </header>

      <details className="howto" open={state.log.length === 0}>
        <summary>Näin kokeilet (2 min)</summary>
        <ol>
          <li>Klikkaa siivoojaa <b>Mikko Korhonen</b> ja valitse <b>Sairas ma 7.12.</b> Hänen kolme käyntiään muuttuvat avoimiksi.</li>
          <li>Avaa <b>Koivisto</b>: paras tuuraaja tuntee kodin ja asuu lähellä. Valitse hänet.</li>
          <li>Avaa <b>Rantanen</b>: ainoa vapaa tuuraaja ehtii vasta 45 min myöhässä, joten käynti merkitään asiakkaan vahvistettavaksi.</li>
          <li>Avaa <b>Lindholm</b> (ikkunanpesu, koira): sopivaa tuuraajaa ei ole, joten järjestelmä ehdottaa uutta aikaa.</li>
          <li>Katso alta <b>asiakasviestit</b> ja <b>tapahtumaloki</b>. Kokeile myös valita joku käsin: säännöt tarkistetaan aina.</li>
        </ol>
      </details>

      <div className="daybar">
        <div className="daynav">
          <button type="button" className="btn ghost" onClick={() => go(prevWorkingDay(date))} disabled={date <= DEMO_TODAY} aria-label="Edellinen arkipäivä">‹</button>
          <h2 className="day">{fmtDate(date)} 2026{date === DEMO_TODAY && <span className="today">demopäivä</span>}</h2>
          <button type="button" className="btn ghost" onClick={() => go(nextWorkingDay(date))} aria-label="Seuraava arkipäivä">›</button>
        </div>
        <div className="status" role="status">
          {openToday.length > 0
            ? <span className="pill bad">{openToday.length} {openToday.length === 1 ? "käynti" : "käyntiä"} ilman siivoojaa</span>
            : <span className="pill ok">Kaikilla käynneillä on siivooja</span>}
          {confirmPending > 0 && <span className="pill warn">{confirmPending} odottaa asiakkaan vahvistusta</span>}
        </div>
      </div>

      {state.error && (
        <div className="error" role="alert">
          <span>{state.error}</span>
          <button type="button" className="link" onClick={() => dispatch({ type: "clearError" })}>Sulje</button>
        </div>
      )}

      <main className="grid">
        <section className="card tl-card">
          <Timeline world={world} date={date} selection={selection} onSelect={setSelection} />
          <p className="legend">
            <span className="lg s-kotisiivous" />Kotisiivous <span className="lg s-ikkunanpesu" />Ikkunanpesu <span className="lg s-muuttosiivous" />Muuttosiivous
            <span className="lg st-avoin" />Ei siivoojaa
          </p>
        </section>

        <aside className="card side" ref={sideRef}>
          {visit ? (
            <VisitPanel key={visit.id + visit.status} world={world} visit={visit} dispatch={dispatch} onOpenCleaner={(id) => setSelection({ kind: "cleaner", id })} />
          ) : cleaner ? (
            <CleanerPanel world={world} cleaner={cleaner} date={date} dispatch={dispatch} onOpenVisit={openVisit} />
          ) : (
            <div className="panel">
              <p className="eyebrow">Työjono</p>
              <h2>Avoimet käynnit</h2>
              {openAll.length === 0 ? (
                <p className="muted">Ei avoimia käyntejä. Klikkaa siivoojan nimeä ilmoittaaksesi sairastumisen, tai klikkaa käyntiä nähdäksesi sen tiedot.</p>
              ) : (
                <ul className="list">
                  {openAll.map((v) => {
                    const c = world.customers.find((x) => x.id === v.customerId)!;
                    return (
                      <li key={v.id}>
                        <button type="button" className="link" onClick={() => openVisit(v.id)}>
                          {fmtDate(v.date)} {fmtTime(v.start)} {c.name}, {c.district}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
          {selection && <button type="button" className="link back" onClick={() => setSelection(null)}>← Työjonoon</button>}
        </aside>
      </main>

      <section className="card bottom">
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={tab === "msg"} className={tab === "msg" ? "on" : ""} onClick={() => setTab("msg")}>
            Asiakasviestit{unsent > 0 && <span className="count">{unsent}</span>}
          </button>
          <button type="button" role="tab" aria-selected={tab === "log"} className={tab === "log" ? "on" : ""} onClick={() => setTab("log")}>
            Tapahtumaloki{state.log.length > 0 && <span className="count n">{state.log.length}</span>}
          </button>
        </div>
        {tab === "msg" ? (
          state.messages.length === 0 ? <p className="muted">Viestiluonnokset ilmestyvät tähän, kun valitset tuuraajan tai uuden ajan.</p> : (
            <ul className="msgs">
              {state.messages.map((m) => (
                <li key={m.id} className={m.sent ? "sent" : ""}>
                  <p className="to">Vastaanottaja: {m.customerName} · tekstiviesti{m.sent && " · merkitty lähetetyksi"}</p>
                  <p className="text">{m.text}</p>
                  {!m.sent && (
                    <div className="actions">
                      <button type="button" className="btn" onClick={() => navigator.clipboard?.writeText(m.text)}>Kopioi</button>
                      <button type="button" className="btn primary" onClick={() => dispatch({ type: "messageSent", id: m.id })}>Merkitse lähetetyksi</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )
        ) : state.log.length === 0 ? <p className="muted">Jokainen muutos kirjataan tähän.</p> : (
          <ol className="log">{state.log.map((l) => <li key={l.id}><time>{l.at}</time> {l.text}</li>)}</ol>
        )}
      </section>

      <footer>
        Demo Kotovan ennakkotehtävää varten. Kaikki nimet ja tiedot ovat kuvitteellisia, eikä demo ole yhteydessä oikeisiin järjestelmiin. Viestejä ei lähetetä.
      </footer>
    </div>
  );
}
