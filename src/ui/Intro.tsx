import { useT } from "../i18n.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";

/**
 * The first screen: where this tool sits in a home-cleaning customer's journey,
 * what it does better than the usual phone-and-paper morning, and a short path through the demo.
 * The company is fictional; the journey is how regular home cleaning typically works in Finland.
 */
const COPY = {
  fi: {
    eyebrow: "Kuvitteellinen kotisiivousyritys · arkiaamu klo 6.45",
    title: ["Siivooja sairastui yöllä.", "Asiakkaille on luvattu, että", "joku tulee silti."],
    lead: "Säännöllisessä kotisiivouksessa asiakkaalla on oma vakiosiivooja. Kun hän sairastuu, tilalle tulee toinen siivooja ja asiakkaalle kerrotaan ajoissa. Tuuraus on työvuorosuunnittelijan työkalu juuri tähän aamuun.",
    start: "Aloita aamu",
    code: "Lähdekoodi",
    journeyH: "Asiakkaan matka",
    journeyNote: "Demo kattaa kohdat 5–7. Muut on kuvattu, jotta näkyy mihin se liittyy.",
    journey: [
      ["Hinta-arvio", "Neliöt ja paketti, tilaus verkossa tai puhelimella"],
      ["Arviokäynti", "Kodin läpikäynti, kiinteä kuukausihinta"],
      ["Vakiosiivooja", "Sama siivooja ja kiinteä aika joka kerta"],
      ["Säännölliset käynnit", "Avain, lemmikit ja toiveet kirjattu"],
      ["Siivooja sairastuu", "Ilmoitus aamulla, käynnit auki"],
      ["Tuuraaja tulee", "Asiakas saa tiedon ja vahvistaa muutoksen"],
      ["Lasku ja laatutakuu", "Puutteet korjataan, jos niistä ilmoitetaan 24 h:n sisällä"],
    ],
    here: "Tämä demo",
    betterH: "Mitä Tuuraus tekee toisin",
    colBefore: "Tavallisesti",
    colAfter: "Tuurauksessa",
    better: [
      ["Ilmoitus", "Siivooja soittaa, suunnittelija kirjaa käsin.", "Tekstiviesti tulee järjestelmään. Selvä sairastuminen merkitään heti, epäselvä jää ihmiselle."],
      ["Tuuraaja", "Soitellaan läpi, kuka ehtii.", "Ehdokkaat järjestyksessä perusteluineen: vapaa aika ajomatkoineen, osaaminen, allergiat ja tunteeko kodin."],
      ["Asiakas", "Soitto toimistoaikana.", "Viesti on valmiina. Jos aika muuttuu yli 30 min, asiakas vahvistaa linkistä milloin tahansa."],
      ["Toiminnanohjaus", "Muutokset kirjataan vielä toiseen järjestelmään.", "Jokainen muutos lähtee tapahtumana ERP:hen, uudelleenyrityksin ja ilman tuplia."],
      ["Asiakas sairastuu", "Soitto asiakaspalveluun toimistoaikana.", "Asiakas siirtää käynnin samasta linkistä ja saa uuden ajan heti."],
      ["Laatutakuu", "Reklamaatio puhelimella tai sähköpostilla.", "Kysely käynnin jälkeen. Jos jotain jäi tekemättä, korjauskäynti varataan heti."],
      ["Virheet", "Väärä merkintä korjataan soittamalla uudelleen.", "Kaiken voi kumota, myös sairausmerkinnän."],
    ],
    tryH: "Kokeile viidessä minuutissa",
    tryRole: "Olet työvuorosuunnittelija.",
    tryList: [
      "Vastaanota Mikon tekstiviesti. Autopilotti täyttää minkä voi.",
      "Ratkaise loput: valitse tuuraaja tai ehdota uutta aikaa.",
      "Lähetä asiakasviestit ja avaa asiakkaan vahvistuslinkki.",
      "Lähetä laatukysely ja vastaa asiakkaana: puute varaa korjauskäynnin.",
      "Katso Integraatiot-näkymästä, mitä ERP:hen lähti.",
    ],
    smsFrom: "Mikko K.",
    sms: "Huomenta, kuumetta yöllä. En pääse tänään töihin.",
    smsOpens: "3 käyntiä avautuu tänään",
    smsNext: ["9.00 Lauttasaari", "12.30 Töölö", "15.00 Munkkiniemi"],
    footnote: "Kaikki nimet ja tiedot ovat keksittyjä. Demo ei ole yhteydessä oikeisiin järjestelmiin.",
  },
  en: {
    eyebrow: "A fictional home-cleaning company · weekday, 6.45 am",
    title: ["A cleaner fell sick overnight.", "The customers were promised that", "someone still comes."],
    lead: "In regular home cleaning every customer has their own cleaner. When that cleaner is sick, another one steps in and the customer is told in time. Tuuraus is the shift planner's tool for exactly this morning.",
    start: "Start the morning",
    code: "Source code",
    journeyH: "The customer's journey",
    journeyNote: "The demo covers steps 5–7. The rest is shown so you can see where it fits.",
    journey: [
      ["Price estimate", "Size and package, ordered online or by phone"],
      ["Assessment visit", "A walk through the home, a fixed monthly price"],
      ["Regular cleaner", "The same cleaner and the same time every visit"],
      ["Regular visits", "Keys, pets and wishes on record"],
      ["Cleaner falls sick", "A message in the morning, visits open"],
      ["Substitute arrives", "The customer is told and confirms changes"],
      ["Invoice and guarantee", "Shortcomings are fixed if reported within 24 h"],
    ],
    here: "This demo",
    betterH: "What Tuuraus does differently",
    colBefore: "Usually",
    colAfter: "In Tuuraus",
    better: [
      ["Sick report", "The cleaner calls, the planner types it in.", "The text message reaches the system. A clear sick report is marked at once; an unclear one is left to a person."],
      ["Substitute", "Call around to see who has time.", "Ranked candidates with reasons: free time including travel, skills, allergies and whether they know the home."],
      ["Customer", "A phone call during office hours.", "The message is drafted. If the time moves over 30 min, the customer confirms from a link at any hour."],
      ["ERP", "Changes are typed into a second system.", "Every change goes to the ERP as an event, with retries and no duplicates."],
      ["Customer is ill", "A call to customer service in office hours.", "The customer moves the visit from the same link and gets a new time at once."],
      ["Quality guarantee", "Complaints by phone or email.", "A survey after the visit. If something was left undone, a fix visit is booked at once."],
      ["Mistakes", "A wrong entry means another round of calls.", "Everything can be undone, even the sick mark."],
    ],
    tryH: "Try it in five minutes",
    tryRole: "You are the shift planner.",
    tryList: [
      "Receive Mikko's text message. The autopilot fills what it can.",
      "Solve the rest: pick a substitute or suggest a new time.",
      "Send the customer messages and open the customer's confirmation link.",
      "Send the quality survey and answer as the customer: a shortcoming books a fix visit.",
      "Open the Integrations view to see what went to the ERP.",
    ],
    smsFrom: "Mikko K.",
    sms: "Morning, I had a fever overnight. I can't come to work today.",
    smsOpens: "3 visits open up today",
    smsNext: ["9.00 Lauttasaari", "12.30 Töölö", "15.00 Munkkiniemi"],
    footnote: "All names and data are made up. The demo is not connected to any real system.",
  },
} as const;

export function Intro({ onStart }: { onStart: () => void }) {
  const t = useT();
  const c = COPY[t.lang];
  return (
    <main className="intro">
      <div className="intro-top">
      <section className="intro-hero">
        <p className="intro-eyebrow">{c.eyebrow}</p>
        <h2>{c.title[0]}<br />{c.title[1]} <span className="hl">{c.title[2]}</span></h2>
        <p className="intro-lead">{c.lead}</p>
        <div className="intro-cta">
          <button type="button" className="btn primary" onClick={onStart}>{c.start}<Icon name="right" size={16} /></button>
          <a className="btn secondary" href="https://github.com/Arsham1ho/tuuraus" target="_blank" rel="noopener">{c.code}</a>
        </div>
      </section>
      <figure className="intro-phone glass" aria-label={c.sms}>
        <div className="ph-head"><Avatar name="Mikko Korhonen" size={34} /><b>{c.smsFrom}</b><time>06.45</time></div>
        <p className="bubble">{c.sms}</p>
        <figcaption>
          <span className="ph-open"><Icon name="alertCircle" size={15} />{c.smsOpens}</span>
          <ul>{c.smsNext.map((v) => <li key={v}>{v}</li>)}</ul>
        </figcaption>
      </figure>
      </div>

      <section className="intro-sec" aria-labelledby="j-h">
        <div className="intro-sec-head"><h3 id="j-h">{c.journeyH}</h3><p className="muted">{c.journeyNote}</p></div>
        <ol className="journey">
          {c.journey.map(([h, p], i) => (
            <li key={h} className={i >= 4 ? "here" : undefined}>
              <span className="j-n">{i + 1}</span>
              <b>{h}</b>
              <span className="j-p">{p}</span>
              {i >= 4 && <span className="chip j-chip">{c.here}</span>}
            </li>
          ))}
        </ol>
      </section>

      <div className="intro-two">
        <section className="intro-sec glass better" aria-labelledby="b-h">
          <h3 id="b-h">{c.betterH}</h3>
          <table>
            <thead><tr><th scope="col"><span className="sr-only">—</span></th><th scope="col">{c.colBefore}</th><th scope="col">{c.colAfter}</th></tr></thead>
            <tbody>
              {c.better.map(([k, before, after]) => (
                <tr key={k}><th scope="row">{k}</th><td className="muted">{before}</td><td>{after}</td></tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="intro-sec glass try" aria-labelledby="t-h">
          <h3 id="t-h">{c.tryH}</h3>
          <p className="muted">{c.tryRole}</p>
          <ol className="try-list">
            {c.tryList.map((s, i) => <li key={s}><span className="j-n">{i + 1}</span><span>{s}</span></li>)}
          </ol>
          <button type="button" className="btn primary" onClick={onStart}>{c.start}<Icon name="right" size={16} /></button>
        </section>
      </div>

      <p className="intro-foot muted">{c.footnote}</p>
    </main>
  );
}
