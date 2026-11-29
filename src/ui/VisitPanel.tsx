import { useState } from "react";
import { nextFreeSlots } from "../domain/reschedule";
import { rankSubstitutes } from "../domain/substitutes";
import { fmtDate, fmtTime } from "../domain/time";
import type { Visit, World } from "../domain/types";
import type { Action } from "../state/store";

const SERVICE = { kotisiivous: "Kotisiivous", ikkunanpesu: "Ikkunanpesu", muuttosiivous: "Muuttosiivous" } as const;
const STATUS = { suunniteltu: "Suunniteltu", avoin: "Ei siivoojaa", tuurattu: "Tuurattu", siirretty: "Siirretty uuteen aikaan" } as const;

interface Props {
  world: World;
  visit: Visit;
  dispatch: (a: Action) => void;
  onOpenCleaner: (id: string) => void;
}

export function VisitPanel({ world, visit, dispatch, onOpenCleaner }: Props) {
  const [showAll, setShowAll] = useState(false);
  const [override, setOverride] = useState("");
  const c = world.customers.find((x) => x.id === visit.customerId)!;
  const regular = world.cleaners.find((x) => x.id === c.regularCleanerId)!;
  const current = world.cleaners.find((x) => x.id === visit.cleanerId);
  const isOpen = visit.status === "avoin";

  const ranking = isOpen ? rankSubstitutes(world, visit) : null;
  const slots = ranking && ranking.candidates.length === 0 ? nextFreeSlots(world, visit) : [];
  const shown = ranking ? (showAll ? ranking.candidates : ranking.candidates.slice(0, 3)) : [];
  const best = ranking?.candidates[0]?.score ?? 1;

  return (
    <div className="panel">
      <p className="eyebrow">Käynti · {STATUS[visit.status]}</p>
      <h2>{c.name}, {c.district}</h2>
      <dl className="facts">
        <dt>Aika</dt>
        <dd>
          {fmtDate(visit.date)} klo {fmtTime(visit.start)}–{fmtTime(visit.start + visit.durationMin)}
          {(visit.start !== visit.originalStart || visit.date !== visit.originalDate) && (
            <span className="was"> (sovittu {fmtDate(visit.originalDate)} klo {fmtTime(visit.originalStart)})</span>
          )}
        </dd>
        <dt>Palvelu</dt><dd>{SERVICE[visit.service]}, {c.pkg}</dd>
        <dt>Vakiosiivooja</dt><dd>{regular.name}</dd>
        {current && current.id !== regular.id && <><dt>Tekijä nyt</dt><dd>{current.name}</dd></>}
        <dt>Lemmikit</dt><dd>{c.pets.length ? c.pets.join(", ") : "ei"}</dd>
        <dt>Sisäänpääsy</dt><dd>{c.access}</dd>
      </dl>

      {visit.needsCustomerConfirm && (
        <p className="note warn">Aika muuttui yli 30 minuuttia. Asiakkaan pitää vahvistaa uusi aika ja oven avaus. Viestiluonnos on valmiina alla.</p>
      )}

      {visit.status === "suunniteltu" && (
        <p className="note">Jos {regular.name.split(" ")[0]} ei pääse, merkitse hänet sairaaksi. Käynti siirtyy silloin tuurattavaksi.
          <button type="button" className="link" onClick={() => onOpenCleaner(visit.cleanerId!)}>Avaa {current?.name}</button>
        </p>
      )}

      {ranking && ranking.candidates.length > 0 && (
        <section>
          <h3>Ehdotetut tuuraajat</h3>
          <ol className="cands">
            {shown.map((k, i) => (
              <li key={k.cleaner.id} className={`cand${i === 0 ? " top" : ""}`}>
                <div className="cand-head">
                  <span className="cand-name">{k.cleaner.name}</span>
                  <span className="score" aria-label={`Pisteet ${k.score}`}>{k.score} p</span>
                </div>
                <div className="bar"><span style={{ width: `${Math.max(6, (k.score / best) * 100)}%` }} /></div>
                <ul className="chips">{k.reasons.map((r) => <li key={r} className={r.includes("vahvista") ? "chip warn" : "chip"}>{r}</li>)}</ul>
                <button type="button" className="btn primary" onClick={() => dispatch({ type: "assign", visitId: visit.id, cleanerId: k.cleaner.id })}>
                  Valitse tuuraajaksi
                </button>
              </li>
            ))}
          </ol>
          {ranking.candidates.length > 3 && (
            <button type="button" className="link" onClick={() => setShowAll(!showAll)}>
              {showAll ? "Näytä vain 3 parasta" : `Näytä kaikki ${ranking.candidates.length}`}
            </button>
          )}
        </section>
      )}

      {ranking && ranking.candidates.length === 0 && (
        <section>
          <p className="note bad"><b>{fmtDate(visit.date)}: ei sopivaa tuuraajaa</b> Ehdotetaan uutta aikaa arkipäivälle klo 8–18. Pyhäpäivät ohitetaan, ja vakiosiivooja on etusijalla.</p>
          <h3>Vapaat ajat</h3>
          {slots.length === 0 && <p className="muted">Seuraavilta 15 arkipäivältä ei löytynyt vapaata aikaa. Ota yhteys asiakkaaseen.</p>}
          <ul className="slots">
            {slots.map((s) => (
              <li key={s.date + s.cleanerId} className="slot">
                <div>
                  <b>{fmtDate(s.date)} klo {fmtTime(s.start)}</b>
                  <span className="muted"> · {s.cleanerName}{s.isRegular ? " (vakiosiivooja)" : s.knows ? ` (tuntee kodin)` : ""}</span>
                </div>
                <button type="button" className="btn" onClick={() => dispatch({ type: "reschedule", visitId: visit.id, date: s.date, start: s.start, cleanerId: s.cleanerId })}>
                  Ehdota tätä aikaa
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {ranking && ranking.rejected.length > 0 && (
        <details className="rejected">
          <summary>Miksi muut eivät sovi ({ranking.rejected.length})</summary>
          <ul>{ranking.rejected.map((r) => <li key={r.cleaner.id}><b>{r.cleaner.name}</b>: {r.reason}</li>)}</ul>
        </details>
      )}

      {isOpen && (
        <form className="override" onSubmit={(e) => { e.preventDefault(); if (override) dispatch({ type: "assign", visitId: visit.id, cleanerId: override }); }}>
          <label htmlFor="ov">Valitse joku muu käsin</label>
          <div className="row">
            <select id="ov" value={override} onChange={(e) => setOverride(e.target.value)}>
              <option value="">Valitse siivooja</option>
              {world.cleaners.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
            <button type="submit" className="btn" disabled={!override}>Tarkista ja valitse</button>
          </div>
        </form>
      )}
    </div>
  );
}
