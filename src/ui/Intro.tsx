import { useMemo } from "react";
import { DEMO_TODAY } from "../data/seed.js";
import { useT } from "../i18n.js";
import { initialState, reducer } from "../state/reducer.js";
import { Avatar } from "./Avatar.js";
import { Icon } from "./Icon.js";

/**
 * The first screen. Little text, real product moments: the hero runs the actual
 * autopilot on the demo data, so what it shows is exactly what the app will do.
 */
const SMS = { from: "+358 40 000 0001", fi: "Huomenta, kuumetta yöllä. En pääse tänään töihin.", en: "Morning, I had a fever overnight. I can't come to work today." };

const COPY = {
  fi: {
    time: "Arkiaamu 06.45",
    title: ["Siivooja sairastui", "Kolme kotia", "odottaa"],
    start: "Aloita aamu",
    code: "Lähdekoodi",
    auto: "Autopilotti",
    autoDone: (a: number, n: number) => `${a}/${n} hoidettu`,
    toYou: "Sinulle",
    confirm: "vahvistus",
    footnote: "Kuvitteellinen yritys, keksityt nimet. Ei yhteyttä oikeisiin järjestelmiin.",
  },
  en: {
    time: "Weekday 6.45 am",
    title: ["A cleaner is sick", "Three homes are", "waiting"],
    start: "Start the morning",
    code: "Source code",
    auto: "Autopilot",
    autoDone: (a: number, n: number) => `${a}/${n} handled`,
    toYou: "For you",
    confirm: "confirm",
    footnote: "Fictional company, made-up names. Not connected to any real system.",
  },
} as const;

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
            <span>{c.auto}</span>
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

      <p className="intro-foot">{c.footnote}</p>
    </main>
  );
}
