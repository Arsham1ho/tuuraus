import { useMemo } from "react";
import { DEMO_TODAY } from "../data/seed.js";
import { useT } from "../i18n.js";
import { initialState, reducer } from "../state/reducer.js";
import { Avatar } from "./Avatar.js";
import { Icon, type IconName } from "./Icon.js";

/**
 * The first screen. Little text, real product moments: the hero runs the actual
 * autopilot on the demo data, so what it shows is exactly what the app will do.
 */
const SMS = { from: "+358 40 000 0001", fi: "Huomenta, kuumetta yöllä. En pääse tänään töihin.", en: "Morning, I had a fever overnight. I can't come to work today." };

const COPY = {
  fi: {
    time: "Arkiaamu 06.45",
    title: ["Siivooja sairastui.", "Kolme kotia", "odottaa."],
    lead: "Tuuraus löytää tuuraajat, kertoo asiakkaille ja pitää laatulupauksen.",
    start: "Aloita aamu",
    code: "Lähdekoodi",
    auto: "Autopilotti",
    autoDone: (a: number, n: number) => `${a}/${n} hoidettu`,
    toYou: "Sinulle",
    confirm: "vahvistus",
    journeyH: "Asiakkaan matka",
    journey: ["Hinta-arvio", "Arviokäynti", "Vakiosiivooja", "Käynnit", "Sairastuminen", "Tuuraus", "Laatutakuu"],
    here: "Tämä demo",
    betterH: "Ennen ja nyt",
    better: [
      ["sms", "Puhelu ja kirjaus käsin", "Tekstiviesti kirjautuu itse"],
      ["users", "Soitellaan, kuka ehtii", "Paras tuuraaja perusteluineen"],
      ["link", "Soitto toimistoaikana", "Asiakas vahvistaa linkistä"],
      ["thermo", "Asiakas sairas: soitto", "Siirto linkistä, uusi aika heti"],
      ["star", "Reklamaatio puhelimessa", "Puute varaa korjauskäynnin"],
      ["db", "Kirjaus toiseen järjestelmään", "Muutos ERP:hen itsestään"],
    ] as [IconName, string, string][],
    tryH: "Kokeile viidessä minuutissa",
    tryRole: "Olet työvuorosuunnittelija.",
    tryList: [
      ["sms", "Vastaanota viesti"],
      ["users", "Ratkaise loput"],
      ["link", "Avaa asiakkaan linkki"],
      ["star", "Lähetä laatukysely"],
      ["db", "Katso integraatiot"],
    ] as [IconName, string][],
    footnote: "Kuvitteellinen yritys, keksityt nimet. Ei yhteyttä oikeisiin järjestelmiin.",
  },
  en: {
    time: "Weekday 6.45 am",
    title: ["A cleaner is sick.", "Three homes are", "waiting."],
    lead: "Tuuraus finds substitutes, tells the customers and keeps the quality promise.",
    start: "Start the morning",
    code: "Source code",
    auto: "Autopilot",
    autoDone: (a: number, n: number) => `${a}/${n} handled`,
    toYou: "For you",
    confirm: "confirm",
    journeyH: "The customer's journey",
    journey: ["Estimate", "Assessment", "Regular cleaner", "Visits", "Sick day", "Substitute", "Guarantee"],
    here: "This demo",
    betterH: "Before and now",
    better: [
      ["sms", "A call, typed in by hand", "The text logs itself"],
      ["users", "Call around for whoever is free", "The best substitute, with reasons"],
      ["link", "A call in office hours", "The customer confirms from a link"],
      ["thermo", "Customer ill: a phone call", "Moved from the link, new time at once"],
      ["star", "Complaints by phone", "A shortcoming books a fix visit"],
      ["db", "Typed into a second system", "Every change reaches the ERP"],
    ] as [IconName, string, string][],
    tryH: "Try it in five minutes",
    tryRole: "You are the shift planner.",
    tryList: [
      ["sms", "Receive the text"],
      ["users", "Solve the rest"],
      ["link", "Open the customer link"],
      ["star", "Send the survey"],
      ["db", "See the integrations"],
    ] as [IconName, string][],
    footnote: "Fictional company, made-up names. Not connected to any real system.",
  },
} as const;

const JOURNEY_ICONS: IconName[] = ["calc", "home", "user", "calendar", "thermo", "users", "star"];

export function Intro({ onStart }: { onStart: () => void }) {
  const t = useT();
  const c = COPY[t.lang];

  // The real result of the morning text, from the same reducer the app uses.
  const morning = useMemo(() => {
    const s = reducer(initialState(), { type: "inboundSms", from: SMS.from, text: SMS.fi });
    const w = s.world;
    return w.visits
      .filter((v) => v.plannedCleanerId === "c1" && v.originalDate === DEMO_TODAY)
      .sort((a, b) => a.originalStart - b.originalStart)
      .map((v) => ({
        id: v.id,
        customer: w.customers.find((x) => x.id === v.customerId)!.name,
        at: v.originalStart,
        cleaner: w.cleaners.find((x) => x.id === v.cleanerId)?.name,
        start: v.start,
        open: v.status === "avoin",
        confirm: v.needsCustomerConfirm,
      }));
  }, []);
  const done = morning.filter((m) => !m.open).length;

  return (
    <main className="intro">
      <section className="intro-top">
        <div className="intro-hero">
          <p className="intro-eyebrow"><Icon name="clock" size={15} />{c.time}</p>
          <h2>{c.title[0]}<br />{c.title[1]} <span className="hl">{c.title[2]}</span></h2>
          <p className="intro-lead">{c.lead}</p>
          <div className="intro-cta">
            <button type="button" className="btn primary" onClick={onStart}>{c.start}<Icon name="right" size={16} /></button>
            <a className="btn secondary" href="https://github.com/Arsham1ho/tuuraus" target="_blank" rel="noopener"><Icon name="code" size={16} />{c.code}</a>
          </div>
        </div>

        <figure className="board glass" aria-label={SMS[t.lang]}>
          <div className="board-sms">
            <Avatar name="Mikko Korhonen" size={36} />
            <div>
              <div className="board-from"><b>Mikko K.</b><time>06.45</time></div>
              <p className="bubble">{SMS[t.lang]}</p>
            </div>
          </div>
          <div className="board-auto">
            <span><Icon name="bolt" size={14} />{c.auto}</span>
            <b>{c.autoDone(done, morning.length)}</b>
          </div>
          <ol className="board-rows">
            {morning.map((m) => (
              <li key={m.id} className={m.open ? "open" : m.confirm ? "confirm" : undefined}>
                <time>{t.time(m.at)}</time>
                <span className="board-home"><Avatar name={m.customer} size={28} home /><span>{m.customer}</span></span>
                <Icon name="arrow" size={16} />
                {m.open ? (
                  <span className="board-to you"><Icon name="user" size={15} />{c.toYou}</span>
                ) : (
                  <span className="board-to"><Avatar name={m.cleaner!} size={28} /><span>{m.cleaner!.split(" ")[0]}{m.confirm && <small>{t.time(m.start)} · {c.confirm}</small>}</span></span>
                )}
              </li>
            ))}
          </ol>
        </figure>
      </section>

      <section className="journey-sec" aria-labelledby="j-h">
        <h3 id="j-h" className="sec-label">{c.journeyH}</h3>
        <ol className="journey">
          {c.journey.map((label, i) => (
            <li key={label} className={i >= 4 ? "here" : undefined}>
              <span className="j-dot"><Icon name={JOURNEY_ICONS[i]} size={18} /></span>
              <span className="j-label">{label}</span>
            </li>
          ))}
        </ol>
        <p className="journey-here"><span>{c.here}</span></p>
      </section>

      <section className="compare glass" aria-labelledby="b-h">
        <h3 id="b-h" className="sec-label">{c.betterH}</h3>
        <ul>
          {c.better.map(([icon, before, after]) => (
            <li key={icon}>
              <span className="cmp-icon"><Icon name={icon} size={20} /></span>
              <s>{before}</s>
              <b>{after}</b>
            </li>
          ))}
        </ul>
      </section>

      <section className="try" aria-labelledby="t-h">
        <div className="try-head">
          <h3 id="t-h">{c.tryH}</h3>
          <p>{c.tryRole}</p>
        </div>
        <ol>
          {c.tryList.map(([icon, label], i) => (
            <li key={label}><span className="try-n">{i + 1}</span><Icon name={icon} size={20} /><span>{label}</span></li>
          ))}
        </ol>
        <button type="button" className="btn inverse" onClick={onStart}>{c.start}<Icon name="right" size={16} /></button>
      </section>

      <p className="intro-foot">{c.footnote}</p>
    </main>
  );
}
