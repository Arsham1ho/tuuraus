import { createContext, useContext, type ReactNode } from "react";
import type { Reason, RejectReason } from "./domain/substitutes.js";
import { fmtDate, fmtHours, fmtTime, type Lang } from "./domain/time.js";
import type { Access, Customer, Pet, ServiceType } from "./domain/types.js";

export type { Lang };

/* ---------- events stored in state, turned into text at render time ---------- */

export type LogEvent =
  | { k: "sick"; cleaner: string; from: string; to: string; opened: number; reason?: "sairas" | "loma" }
  | { k: "undo"; cleaner: string; back: number }
  | { k: "assign"; customer: string; date: string; cleaner: string; start: number; confirm: boolean }
  | { k: "resched"; customer: string; from: string; to: string; start: number; cleaner: string }
  | { k: "sent"; customer: string }
  | { k: "auto"; date: string; assigned: number; left: number }
  | { k: "confirmed"; customer: string }
  | { k: "declined"; customer: string }
  | { k: "smsRetry"; customer: string; attempt: number; error: string }
  | { k: "smsSent"; customer: string; attempts: number }
  | { k: "smsDuplicate"; customer: string }
  | { k: "smsGaveUp"; customer: string; attempts: number }
  | { k: "undone" }
  | { k: "inSick"; cleaner: string; opened: number; assigned: number; left: number }
  | { k: "inUnclear"; cleaner: string }
  | { k: "inUnknown"; from: string }
  | { k: "inAlready"; cleaner: string }
  | { k: "erpFailed"; n: number }
  | { k: "homeSick"; customer: string; date: string; start: number; cleaner: string }
  | { k: "feedbackSent"; n: number }
  | { k: "feedback"; customer: string; rating: number; fix?: { date: string; start: number; cleaner: string } };

export type ErrorEvent =
  | { k: "cannot"; cleaner: string; reason: RejectReason }
  | { k: "taken"; reason: RejectReason }
  | { k: "saveFailed" };

export interface MessageData {
  /** sub/resched: the planner's change; homeSick: moved after the customer reported illness; feedback: quality survey. */
  kind: "sub" | "resched" | "homeSick" | "feedback";
  customer: string;
  cleaner: string;
  knows: number;
  isRegular: boolean;
  date: string;
  start: number;
  originalDate: string;
  originalStart: number;
  needsConfirm: boolean;
  /** When a survey was sent (ms); the customer has 24 hours to answer. */
  sentAt?: number;
}

/* ---------- dictionaries ---------- */

const SERVICE = {
  fi: { kotisiivous: "Kotisiivous", ikkunanpesu: "Ikkunanpesu", muuttosiivous: "Muuttosiivous" },
  en: { kotisiivous: "Home cleaning", ikkunanpesu: "Window washing", muuttosiivous: "Move-out cleaning" },
} as const;
const PET = { fi: { koira: "koira", kissa: "kissa" }, en: { koira: "dog", kissa: "cat" } } as const;
const ACCESS = {
  fi: { "asiakas avaa": "Asiakas avaa oven", "avain toimistolla": "Avain toimistolla", avainboksi: "Avainboksi" },
  en: { "asiakas avaa": "Customer opens the door", "avain toimistolla": "Key at the office", avainboksi: "Key box" },
} as const;
const PKG = { fi: { Kevyt: "Kevyt", Perus: "Perus", Premium: "Premium" }, en: { Kevyt: "Light", Perus: "Basic", Premium: "Premium" } } as const;
const SKILL_MISSING = {
  fi: { kotisiivous: "Ei kotisiivouskoulutusta", ikkunanpesu: "Ei ikkunanpesukoulutusta", muuttosiivous: "Ei muuttosiivouskoulutusta" },
  en: { kotisiivous: "Not trained for home cleaning", ikkunanpesu: "Not trained for window washing", muuttosiivous: "Not trained for move-out cleaning" },
} as const;

const first = (name: string) => name.split(" ")[0];
const signed = (n: number) => `${n > 0 ? "+" : ""}${n}`;

const fi = {
  lang: "fi" as Lang,
  subtitle: "Tuuraajan haku, kun siivooja sairastuu",
  introOpen: "Esittely",
  demo: "Demo",
  reset: "Palauta esimerkkidata",
  resetConfirm: "Palautetaanko esimerkkidata? Tekemäsi muutokset poistuvat.",
  guideTitle: "Näin kokeilet",
  guideTitleParts: ["Kokeile ", "kahdessa minuutissa"] as [string, string],
  guideProgress: (d: number, n: number) => `${d}/${n} vaihetta tehty`,
  guideDone: "Valmista. Kaikki tapaukset on käyty läpi.",
  guideHide: "Piilota opas",
  guideShow: "Näytä opas",
  steps: [
    ["Merkitse ", "Mikko Korhonen", " sairaaksi"],
    ["", "Koivisto", ": valitse paras tuuraaja"],
    ["", "Rantanen", ": tuuraaja ehtii vasta 45 min myöhässä"],
    ["", "Lindholm", ": ei tuuraajaa, ehdota uutta aikaa"],
    ["Lähetä asiakasviesti", "", ""],
  ] as [string, string, string][],
  show: "Näytä",
  prevDay: "Edellinen arkipäivä",
  nextDay: "Seuraava arkipäivä",
  toDemoDay: "Demopäivään",
  openCount: (n: number) => `${n} ${n === 1 ? "käynti" : "käyntiä"} ilman siivoojaa`,
  allCovered: "Kaikilla käynneillä on siivooja",
  confirmPending: (n: number) => `${n} odottaa asiakkaan vahvistusta`,
  working: (a: number, b: number) => `${a}/${b} työssä`,
  dismiss: "Sulje ilmoitus",
  noCleaner: "Ei siivoojaa",
  details: "Tiedot",
  queue: "Työjono",
  queueSub: (n: number) => `${n} ${n === 1 ? "käynti odottaa" : "käyntiä odottaa"} tuuraajaa`,
  queueNone: "Ei avoimia käyntejä",
  allDone: "Kaikki käynnit on hoidettu.",
  emptyHelp: "Kun joku sairastuu, valitse hänet päivänäkymästä ja merkitse poissaolo. Hänen käyntinsä tulevat tähän.",
  regularOf: (name: string) => `vakiosiivooja ${first(name)}`,
  tabsLabel: "Viestit ja loki",
  messages: "Asiakasviestit",
  logTab: "Tapahtumaloki",
  messagesEmpty: "Viestiluonnokset ilmestyvät tähän, kun valitset tuuraajan tai uuden ajan.",
  sms: "tekstiviesti",
  sent: "Lähetetty",
  draft: "Luonnos",
  copy: "Kopioi",
  copied: "Viesti kopioitu leikepöydälle.",
  markSent: "Merkitse lähetetyksi",
  logEmpty: "Jokainen muutos kirjataan tähän kellonaikoineen.",
  footer: "Kaikki nimet ja tiedot ovat kuvitteellisia. Demo ei ole yhteydessä oikeisiin järjestelmiin, eikä viestejä lähetetä.",
  // timeline
  dayVisits: "Päivän käynnit",
  cleaner: "Siivooja",
  open: "Avoimet",
  openSub: (n: number) => `${n} ilman siivoojaa`,
  sick: "Sairas",
  confirmShort: "Vahvista asiakkaalta",
  substitute: "Tuuraus",
  moved: "Siirretty",
  at: "klo",
  // visit panel
  status: { suunniteltu: "Suunniteltu", avoin: "Ei siivoojaa", tuurattu: "Tuurattu", siirretty: "Uusi aika ehdotettu" },
  agreed: (d: string, t: string) => `Sovittu ${d} klo ${t}`,
  regular: "Vakiosiivooja",
  doneBy: "Tekijä nyt",
  pkg: "Paketti",
  pets: "Lemmikit",
  noPets: "Ei lemmikkejä",
  access: "Sisäänpääsy",
  confirmNote: "Aika muuttui yli 30 minuuttia. Asiakas vahvistaa uuden ajan ja oven avauksen.",
  showDraft: "Näytä viestiluonnos",
  coveredNote: (name: string) => `${name} hoitaa käynnin.`,
  plannedNote: (name: string) => `Jos ${first(name)} ei pääse, merkitse hänet sairaaksi. Käynti avautuu tuurattavaksi.`,
  openPerson: (name: string) => `Avaa ${name}`,
  suggested: "Ehdotetut tuuraajat",
  best: "Paras vaihtoehto",
  pts: "p",
  scoreLabel: (n: number) => `Pisteet ${n}`,
  choose: "Valitse tuuraajaksi",
  showTop: "Näytä vain 3 parasta",
  showAll: (n: number) => `Näytä kaikki ${n}`,
  noSub: (d: string) => `${d}: ei sopivaa tuuraajaa`,
  noSubBody: "Ehdota asiakkaalle uutta aikaa. Haku kattaa arkipäivät klo 8–18, ohittaa pyhäpäivät ja suosii vakiosiivoojaa.",
  freeTimes: "Vapaat ajat",
  noSlots: "Seuraavilta 15 arkipäivältä ei löytynyt vapaata aikaa. Ota yhteys asiakkaaseen.",
  isRegular: "vakiosiivooja",
  knowsHome: "tuntee kodin",
  propose: "Ehdota tätä aikaa",
  whyNot: "Miksi muut eivät sovi",
  override: "Valitse joku muu käsin",
  pickCleaner: "Valitse siivooja",
  checkPick: "Tarkista ja valitse",
  rulesHint: "Säännöt tarkistetaan aina ennen tallennusta.",
  // cleaner panel
  homeArea: (d: string) => `Kotialue ${d}`,
  skills: "Osaaminen",
  allergies: "Allergiat",
  noAllergies: "Ei allergioita",
  thisWeek: "Tällä viikolla",
  reportAbsence: "Ilmoita poissaolo",
  sickOn: (d: string) => `Sairas ${d}`,
  sickTwo: (a: string, b: string) => `Sairas ${a} ja ${b}`,
  sickHint: "Käynnit avautuvat tuurattaviksi, ja jokaiselle haetaan tuuraaja.",
  sickNote: (name: string, d: string) => `${first(name)} on merkitty sairaaksi ${d}`,
  undo: "Peru sairausmerkintä",
  undoHint: "Avoimet käynnit palaavat hänelle. Jo tuuratut käynnit pysyvät tuuraajalla.",
  visitsOn: (d: string) => `Käynnit ${d}`,
  noVisits: "Ei käyntejä tänä päivänä.",
  coveredBy: (name: string) => `tuuraa ${first(name)}`,
  autoFill: "Täytä automaattisesti",
  autoFillHint: "Valitsee jokaiselle avoimelle käynnille parhaan tuuraajan, vaikeimmat ensin. Voit muuttaa valintoja jälkikäteen.",
  customerConfirmed: "Asiakas vahvisti",
  customerDeclined: "Asiakas ei hyväksy",
  howScore: "Miten pisteet lasketaan?",
  scoreIntro: "Ensin karsitaan ne, jotka eivät voi tulla. Muut järjestetään näillä painoilla.",
  wKnows: "Tuntee kodin",
  wDrive: "Lyhyt ajomatka",
  wStart: "Aloitus ennallaan",
  wHours: "Tasainen tuntikuorma",
  upTo: (n: number) => `${n} p`,
  resetWeights: "Palauta oletuspainot",
  mapAria: (d: string) => `Kartta: asiakas ${d} ja tuuraajien ajomatkat`,
  mapCaption: "Kaavamainen kartta demon koordinaateista. Viiva näyttää, mistä tuuraaja ajaa.",
  send: "Lähetä",
  sendAll: (n: number) => `Lähetä kaikki (${n})`,
  sending: (n: number) => (n > 1 ? `Uusi yritys ${n}/3` : "Lähetetään"),
  failed: "Ei lähetetty",
  tryAgain: "Yritä uudelleen",
  connection: "Tekstiviestiyhteys (simulaatio)",
  conn: { ok: "Toimii", flaky: "Epävakaa: 2 virhettä per viesti", down: "Poikki" },
  connHint: "Kokeile epävakaata yhteyttä: lähetys yrittää uudelleen kasvavin välein, eikä samaa viestiä toimiteta kahdesti.",
  report: "Päiväraportti (CSV)",
  reportHeaders: ["Päivä", "Aika", "Asiakas", "Alue", "Palvelu", "Vakiosiivooja", "Tekijä", "Tila", "Odottaa vahvistusta", "Ajomatka km", "Ajokulut €"],
  yes: "kyllä",
  no: "ei",
  dayCost: (e: string) => `Tuurausten ajokulut noin ${e}`,
  costNote: "Arvio: kilometrikorvaus 0,55 €/km ja ajoaika palkkana (15,54 €/h + sivukulut 30 %).",
  flowTitle: ["Siivooja sairastui? Hoida se ", "viidessä vaiheessa"] as [string, string],
  flowSteps: ["Poissaolo", "Käynnit", "Tuuraajat", "Viestit", "Yhteenveto"],
  flowStepAria: (n: number, name: string) => `Vaihe ${n}: ${name}`,
  stepWord: "Vaihe",
  back: "Takaisin",
  next: "Jatka",
  backToStep: (n: number) => `Takaisin vaiheeseen ${n}`,
  s1Title: "Kuka on poissa?",
  s1Lead: "Valitse siivooja ja poissaolon kesto. Demossa kannattaa valita Mikko Korhonen.",
  s1Visits: (n: number) => (n === 1 ? "1 käynti" : `${n} käyntiä`),
  s1Today: "Vain tänään",
  s1TwoDays: "Tänään ja huomenna",
  s1Submit: "Merkitse sairaaksi",
  s1AlreadySick: "Merkitty sairaaksi",
  s2Title: (n: number) => (n === 1 ? "1 käynti tarvitsee ratkaisun" : `${n} käyntiä tarvitsee ratkaisun`),
  s2Lead: (name: string) => `${name.split(" ")[0]} on poissa, joten nämä käynnit jäivät ilman siivoojaa. Täytä ne kerralla tai käy läpi yksitellen.`,
  s2Auto: "Täytä automaattisesti",
  s2OneByOne: "Käy läpi yksitellen",
  s2AllDone: "Kaikille käynneille on ratkaisu.",
  s3Progress: (i: number, n: number) => `Käynti ${i}/${n}`,
  s3Done: "Kaikki käynnit on hoidettu",
  s3DoneLead: "Seuraavaksi kerrotaan muutoksista asiakkaille.",
  s4Title: "Kerro asiakkaille",
  s4Lead: "Jokaisesta muutoksesta on valmis viesti. Lähetä ne simuloidun tekstiviestipalvelun kautta.",
  s4None: "Ei lähetettäviä viestejä vielä. Ratkaise käynnit ensin.",
  s4AllSent: "Kaikki viestit on lähetetty.",
  s5Title: "Yhteenveto",
  s5Lead: (name: string, span: string) => `${name}: poissaolo ${span}`,
  s5Covered: "hoidettu",
  s5Open: "avoinna",
  s5Waiting: "odottaa vahvistusta",
  s5Cost: "ajokulut",
  s5Reopened: "Käynti avautui uudelleen. Palaa vaiheeseen 3.",
  s5New: "Käsittele uusi poissaolo",
  s5Statuses: { avoin: "Ei ratkaisua", tuurattu: "Tuuraaja", siirretty: "Uusi aika", suunniteltu: "Ennallaan" },
  kpiOpen: "avoinna",
  kpiWaiting: "odottaa",
  kpiWorking: "työssä",
  kpiCost: "ajokulut",
  kpiAllCovered: "Kaikki hoidettu",
  chipKnows: (n: number) => `Tuntee kodin · ${n}`,
  chipNew: "Uusi koti",
  chipDrive: (km: string, min: number) => `${km} km · ${min} min`,
  chipStart: (time: string) => `Klo ${time}`,
  chipShift: (time: string, shift: string) => `Klo ${time} · ${shift} min`,
  chipKey: "Avain toimistolta",
  footerShort: "Kuvitteellinen demo · ei yhteyttä oikeisiin järjestelmiin",
  chooseShort: "Valitse",
  syncServer: "Tallennetaan palvelimelle (Postgres)",
  reasonSick: "Sairas",
  reasonHoliday: "Loma",
  lenToday: "Tänään",
  lenTwo: "2 päivää",
  lenWeek: "Työviikko",
  s1SubmitHoliday: "Merkitse lomalle",
  viewDay: "Päivä",
  viewWeek: "Viikko",
  weekOf: (d: string) => `Viikko alkaen ${d}`,
  wkAbsences: "poissaoloa",
  wkCovered: "tuurattu",
  wkMoved: "uusi aika",
  wkOpen: "avoinna",
  wkCost: "ajokulut",
  onHoliday: "Lomalla",
  openDay: (d: string) => `Avaa ${d}`,
  syncSaving: "Tallennetaan…",
  syncLocal: "Selaintila: muutokset vain tässä selaimessa",
  syncError: "Tallennus epäonnistui",
  settings: "Asetukset",
  language: "Kieli",
  darkMode: "Tumma teema",
  more: "Lisätiedot",
  sendN: (n: number) => (n === 1 ? "Lähetä viesti" : `Lähetä kaikki (${n})`),
  showMap: "Näytä kartalla",
  undoAction: "Kumoa",
  nextOpen: (n: string) => `Seuraava avoin käynti: ${n}`,
  findSubs: (n: number) => `Etsi tuuraajat (${n})`,
  overview: "Päivän tilanne",
  statVisits: "käyntiä",
  statHours: "työtuntia",
  statWorking: "siivoojaa työssä",
  startDemo: "Aloita: Mikko sairastuu",
  previewHint: "Katkoviiva päivänäkymässä näyttää, mihin käynti siirtyisi.",
  themeLight: "Vaalea teema",
  themeDark: "Tumma teema",
  s1ModeSms: "Tekstiviesti",
  s1ModeManual: "Käsin",
  smsFrom: "Lähettäjä",
  smsUnknown: "Tuntematon numero",
  smsText: "Viesti",
  smsPresets: [
    ["Sairas tänään", "Huomenta, kuumetta yöllä. En pääse tänään töihin."],
    ["Kaksi päivää", "Olen kipeänä, flunssa. Tänään ja huomenna pois."],
    ["Epäselvä", "Myöhästyn vähän, bussi jäi."],
  ] as [string, string][],
  smsSend: "Vastaanota viesti",
  smsHint: "Autopilotti hoitaa, sinä hyväksyt.",
  autoBadge: "Autopilotti",
  s2AutoTitle: (done: number, all: number) => `Autopilotti hoiti ${done}/${all} käyntiä`,
  s2Approve: "Hyväksy ja siirry viesteihin",
  s2SolveRest: (n: number) => `Ratkaise loput (${n})`,
  viewInt: "Integraatiot",
  intSms: "Tekstiviestit",
  intApp: "Tuuraus",
  intErp: "ERP",
  intCustomer: "Asiakkaat",
  erpConn: "ERP-yhteys",
  connShort: { ok: "Toimii", flaky: "Epävakaa", down: "Poikki" },
  intDelivered: "toimitettu",
  intPending: "jonossa",
  intFailed: "epäonnistui",
  intSent: "lähetetty",
  intReceived: "saapunut",
  readBy: { ai: "Tekoälymalli luki viestin (Gemini), varmuus", rules: "Sääntöpohjainen tulkinta (varajärjestelmä)" },
  readByShort: "Säännöt",
  intAnswered: "vastannut",
  intEvents: "Tapahtumat ERP:hen",
  intInbox: "Saapuneet tekstiviestit",
  intNone: "Muutokset näkyvät tässä, kun joku merkitään poissaolevaksi.",
  intInboxNone: "Ei viestejä vielä.",
  intApi: "API-kuvaus (OpenAPI)",
  intRetryAll: (n: number) => `Yritä uudelleen (${n})`,
  attemptsN: (n: number) => (n === 1 ? "1 yritys" : `${n} yritystä`),
  inResult: { sick: (a: number, o: number) => `Sairas · ${a}/${o} tuurattu`, unclear: "Ei tunnistettu · käsin", unknownSender: "Tuntematon numero", already: "Jo poissa" },
  customerView: "Asiakkaan näkymä",
  cpHello: (n: string) => `Hei ${n}!`,
  cpLeadSub: "Vakiosiivoojasi ei pääse käynnille. Ehdotamme:",
  cpLeadResched: "Emme löytäneet tuuraajaa, joten ehdotamme uutta aikaa:",
  cpWas: (d: string, t: string) => `Sovittu aika oli ${d} klo ${t}`,
  cpKnows: (n: number) => `On siivonnut kotisi ${n} ${n === 1 ? "kerran" : "kertaa"}`,
  cpNewCleaner: "Uusi siivooja kotiisi",
  cpAccept: "Sopii",
  cpDecline: "Ei sovi",
  cpAccepted: "Kiitos! Aika on vahvistettu.",
  cpDeclined: "Kiitos tiedosta. Otamme yhteyttä uuden ajan sopimiseksi.",
  cpClosed: "Tähän ehdotukseen ei voi enää vastata.",
  cpNotFound: "Linkki ei ole voimassa.",
  cpError: "Vastausta ei voitu tallentaa. Yritä uudelleen.",
  cpLoading: "Ladataan…",
  cpFooter: "Kuvitteellinen demo · ei oikea asiakasviesti",
  cpLeadHomeSick: "Kiitos ilmoituksesta. Siirsimme käynnin uuteen aikaan:",
  cpInfo: "Sinun ei tarvitse tehdä mitään. Siivooja tulee sovitusti.",
  cpSickTitle: "Onko kotona flunssaa?",
  cpSickText: "Siivoojien terveyden vuoksi käynti siirretään, jos kotona on flunssan oireita. Saat uuden ajan heti.",
  cpSickBtn: "Kotona on sairautta, siirrä käynti",
  cpSickAsk: "Siirretäänkö käynti seuraavaan vapaaseen aikaan?",
  cpSickYes: "Siirrä käynti",
  cpCancel: "Peru",
  cpFbTitle: "Miten siivous onnistui?",
  cpFbLead: (c: string, d: string) => `${c} siivosi kotisi ${d}`,
  cpFbRating: "Arvio",
  cpFbStar: (n: number) => `${n} / 5`,
  cpFbMissed: "Jäikö jotain tekemättä?",
  cpAreas: { keittio: "Keittiö", kylpyhuone: "Kylpyhuone", lattiat: "Lattiat", polyt: "Pölyt", muu: "Muu" },
  cpFbComment: "Lisätietoja (vapaaehtoinen)",
  cpFbSend: "Lähetä palaute",
  cpFbDeadline: (d: string, tm: string) => `Vastaa ${d} klo ${tm} mennessä. Korjaamme puutteet veloituksetta, kun niistä kerrotaan 24 tunnin kuluessa.`,
  cpFbThanks: "Kiitos palautteesta!",
  cpFbFix: (d: string, tm: string, c: string) => `Varasimme korjauskäynnin ${d} klo ${tm}, siivoojana ${c}. Se on veloitukseton.`,
  cpFbGood: "Mukava kuulla, että kaikki onnistui.",
  cpFbClosed: "Palauteaika (24 h) on päättynyt. Ota yhteyttä asiakaspalveluun.",
  s5Survey: (n: number) => `Lähetä laatukysely (${n})`,
  s5SurveyHint: "Tuotannossa kysely lähtee automaattisesti, kun käynti on päättynyt. Asiakkaalla on 24 h aikaa kertoa puutteista.",
  fbSent: "Kysely lähetetty",
  fbRated: (r: number) => `Arvio ${r}/5`,
  fbFix: (d: string) => `Korjauskäynti ${d}`,
  fixShort: "Korjauskäynti",
  replyHomeSick: "Kotona sairautta",
};

type Dict = typeof fi;

const en: Dict = {
  lang: "en",
  subtitle: "Find a substitute when a cleaner falls sick",
  introOpen: "Introduction",
  demo: "Demo",
  reset: "Reset sample data",
  resetConfirm: "Reset the sample data? Your changes will be lost.",
  guideTitle: "How to try it",
  guideTitleParts: ["Try it in ", "two minutes"],
  guideProgress: (d, n) => `${d}/${n} steps done`,
  guideDone: "Done. You have seen every case.",
  guideHide: "Hide guide",
  guideShow: "Show guide",
  steps: [
    ["Mark ", "Mikko Korhonen", " as sick"],
    ["", "Koivisto", ": choose the best substitute"],
    ["", "Rantanen", ": the substitute can only start 45 min late"],
    ["", "Lindholm", ": no substitute, propose a new time"],
    ["Send a customer message", "", ""],
  ],
  show: "Show",
  prevDay: "Previous working day",
  nextDay: "Next working day",
  toDemoDay: "Back to demo day",
  openCount: (n) => `${n} ${n === 1 ? "visit" : "visits"} without a cleaner`,
  allCovered: "Every visit has a cleaner",
  confirmPending: (n) => `${n} awaiting customer confirmation`,
  working: (a, b) => `${a}/${b} working`,
  dismiss: "Dismiss",
  noCleaner: "No cleaner",
  details: "Details",
  queue: "Work queue",
  queueSub: (n) => `${n} ${n === 1 ? "visit needs" : "visits need"} a substitute`,
  queueNone: "No open visits",
  allDone: "All visits are covered.",
  emptyHelp: "When someone falls sick, select them in the day view and report the absence. Their visits will appear here.",
  regularOf: (name) => `regular cleaner ${first(name)}`,
  tabsLabel: "Messages and log",
  messages: "Customer messages",
  logTab: "Activity log",
  messagesEmpty: "Message drafts appear here when you choose a substitute or a new time.",
  sms: "text message",
  sent: "Sent",
  draft: "Draft",
  copy: "Copy",
  copied: "Message copied to the clipboard.",
  markSent: "Mark as sent",
  logEmpty: "Every change is recorded here with its time.",
  footer: "All names and data are made up. The demo is not connected to any real system, and no messages are sent.",
  dayVisits: "Visits of the day",
  cleaner: "Cleaner",
  open: "Open",
  openSub: (n) => `${n} without a cleaner`,
  sick: "Sick",
  confirmShort: "Confirm with customer",
  substitute: "Substitute",
  moved: "Moved",
  at: "at",
  status: { suunniteltu: "Planned", avoin: "No cleaner", tuurattu: "Covered", siirretty: "New time proposed" },
  agreed: (d, t) => `Agreed ${d} at ${t}`,
  regular: "Regular cleaner",
  doneBy: "Done by",
  pkg: "Package",
  pets: "Pets",
  noPets: "No pets",
  access: "Access",
  confirmNote: "The time moved by more than 30 minutes. The customer must confirm the new time and door access.",
  showDraft: "Show message draft",
  coveredNote: (name) => `${name} will do the visit.`,
  plannedNote: (name) => `If ${first(name)} can't make it, mark them as sick. The visit then opens for a substitute.`,
  openPerson: (name) => `Open ${name}`,
  suggested: "Suggested substitutes",
  best: "Best match",
  pts: "pts",
  scoreLabel: (n) => `Score ${n}`,
  choose: "Choose as substitute",
  showTop: "Show only the top 3",
  showAll: (n) => `Show all ${n}`,
  noSub: (d) => `${d}: no suitable substitute`,
  noSubBody: "Propose a new time to the customer. The search covers weekdays 8–18, skips public holidays and prefers the regular cleaner.",
  freeTimes: "Free times",
  noSlots: "No free time in the next 15 working days. Contact the customer.",
  isRegular: "regular cleaner",
  knowsHome: "knows the home",
  propose: "Propose this time",
  whyNot: "Why the others don't fit",
  override: "Pick someone else manually",
  pickCleaner: "Choose a cleaner",
  checkPick: "Check and choose",
  rulesHint: "The rules are always checked before saving.",
  homeArea: (d) => `Home area ${d}`,
  skills: "Skills",
  allergies: "Allergies",
  noAllergies: "No allergies",
  thisWeek: "This week",
  reportAbsence: "Report an absence",
  sickOn: (d) => `Sick ${d}`,
  sickTwo: (a, b) => `Sick ${a} and ${b}`,
  sickHint: "The visits open up and a substitute is searched for each one.",
  sickNote: (name, d) => `${first(name)} is marked sick on ${d}.`,
  undo: "Undo sick mark",
  undoHint: "Open visits go back to them. Visits already covered stay with the substitute.",
  visitsOn: (d) => `Visits ${d}`,
  noVisits: "No visits on this day.",
  coveredBy: (name) => `covered by ${first(name)}`,
  autoFill: "Auto-fill",
  autoFillHint: "Picks the best substitute for every open visit, hardest first. You can change the choices afterwards.",
  customerConfirmed: "Customer confirmed",
  customerDeclined: "Customer declined",
  howScore: "How is the score calculated?",
  scoreIntro: "Anyone who can't come is ruled out first. The rest are ranked by these weights.",
  wKnows: "Knows the home",
  wDrive: "Short drive",
  wStart: "Start time unchanged",
  wHours: "Even workload",
  upTo: (n) => `${n} pts`,
  resetWeights: "Reset default weights",
  mapAria: (d) => `Map: customer in ${d} and the substitutes' drives`,
  mapCaption: "Schematic map drawn from the demo coordinates. Each line shows where a substitute drives from.",
  send: "Send",
  sendAll: (n) => `Send all (${n})`,
  sending: (n) => (n > 1 ? `Retry ${n}/3` : "Sending"),
  failed: "Not sent",
  tryAgain: "Try again",
  connection: "SMS connection (simulated)",
  conn: { ok: "Working", flaky: "Flaky: 2 errors per message", down: "Down" },
  connHint: "Try the flaky connection: sending retries with growing delays, and the same message is never delivered twice.",
  report: "Day report (CSV)",
  reportHeaders: ["Date", "Time", "Customer", "Area", "Service", "Regular cleaner", "Done by", "Status", "Awaiting confirmation", "Drive km", "Drive cost €"],
  yes: "yes",
  no: "no",
  dayCost: (e) => `Substitute driving about ${e}`,
  costNote: "Estimate: mileage €0.55/km plus driving time as wages (€15.54/h + 30% side costs).",
  flowTitle: ["A cleaner is sick? Sort it out ", "in five steps"],
  flowSteps: ["Absence", "Visits", "Substitutes", "Messages", "Summary"],
  flowStepAria: (n, name) => `Step ${n}: ${name}`,
  stepWord: "Step",
  back: "Back",
  next: "Continue",
  backToStep: (n) => `Back to step ${n}`,
  s1Title: "Who is away?",
  s1Lead: "Choose the cleaner and how long they are away. For the demo, pick Mikko Korhonen.",
  s1Visits: (n) => (n === 1 ? "1 visit" : `${n} visits`),
  s1Today: "Today only",
  s1TwoDays: "Today and tomorrow",
  s1Submit: "Mark as sick",
  s1AlreadySick: "Marked sick",
  s2Title: (n) => (n === 1 ? "1 visit needs a solution" : `${n} visits need a solution`),
  s2Lead: (name) => `${name.split(" ")[0]} is away, so these visits have no cleaner. Fill them all at once or go one by one.`,
  s2Auto: "Auto-fill",
  s2OneByOne: "Go one by one",
  s2AllDone: "Every visit has a solution.",
  s3Progress: (i, n) => `Visit ${i}/${n}`,
  s3Done: "All visits are handled",
  s3DoneLead: "Next, tell the customers about the changes.",
  s4Title: "Tell the customers",
  s4Lead: "Every change has a ready message. Send them through the simulated text-message service.",
  s4None: "No messages to send yet. Solve the visits first.",
  s4AllSent: "All messages are sent.",
  s5Title: "Summary",
  s5Lead: (name, span) => `${name}: away ${span}.`,
  s5Covered: "handled",
  s5Open: "open",
  s5Waiting: "awaiting confirmation",
  s5Cost: "driving cost",
  s5Reopened: "A visit opened again. Go back to step 3.",
  s5New: "Handle a new absence",
  s5Statuses: { avoin: "No solution", tuurattu: "Substitute", siirretty: "New time", suunniteltu: "Unchanged" },
  kpiOpen: "open",
  kpiWaiting: "waiting",
  kpiWorking: "working",
  kpiCost: "driving",
  kpiAllCovered: "All covered",
  chipKnows: (n) => `Knows home · ${n}`,
  chipNew: "New home",
  chipDrive: (km, min) => `${km} km · ${min} min`,
  chipStart: (time) => `At ${time}`,
  chipShift: (time, shift) => `At ${time} · ${shift} min`,
  chipKey: "Key at office",
  footerShort: "Made-up demo · not connected to real systems",
  chooseShort: "Choose",
  syncServer: "Saved on the server (Postgres)",
  reasonSick: "Sick",
  reasonHoliday: "Holiday",
  lenToday: "Today",
  lenTwo: "2 days",
  lenWeek: "Work week",
  s1SubmitHoliday: "Mark on holiday",
  viewDay: "Day",
  viewWeek: "Week",
  weekOf: (d) => `Week from ${d}`,
  wkAbsences: "absences",
  wkCovered: "covered",
  wkMoved: "new time",
  wkOpen: "open",
  wkCost: "driving",
  onHoliday: "On holiday",
  openDay: (d) => `Open ${d}`,
  syncSaving: "Saving…",
  syncLocal: "Browser mode: changes stay in this browser",
  syncError: "Saving failed",
  settings: "Settings",
  language: "Language",
  darkMode: "Dark theme",
  more: "More details",
  sendN: (n) => (n === 1 ? "Send message" : `Send all (${n})`),
  showMap: "Show on map",
  undoAction: "Undo",
  nextOpen: (n) => `Next open visit: ${n}`,
  findSubs: (n) => `Find substitutes (${n})`,
  overview: "Today at a glance",
  statVisits: "visits",
  statHours: "work hours",
  statWorking: "cleaners working",
  startDemo: "Start: Mikko falls sick",
  previewHint: "The dashed outline in the day view shows where the visit would go.",
  themeLight: "Light theme",
  themeDark: "Dark theme",
  s1ModeSms: "Text message",
  s1ModeManual: "Manual",
  smsFrom: "From",
  smsUnknown: "Unknown number",
  smsText: "Message",
  smsPresets: [
    ["Sick today", "Morning, fever overnight. I can't come to work today."],
    ["Two days", "I'm ill with the flu. Off today and tomorrow."],
    ["Unclear", "Running a bit late, missed the bus."],
  ],
  smsSend: "Receive message",
  smsHint: "The autopilot does the work, you approve.",
  autoBadge: "Autopilot",
  s2AutoTitle: (done: number, all: number) => `Autopilot covered ${done} of ${all} visits`,
  s2Approve: "Approve and go to messages",
  s2SolveRest: (n: number) => `Solve the rest (${n})`,
  viewInt: "Integrations",
  intSms: "Text messages",
  intApp: "Tuuraus",
  intErp: "ERP",
  intCustomer: "Customers",
  erpConn: "ERP connection",
  connShort: { ok: "Working", flaky: "Flaky", down: "Down" },
  intDelivered: "delivered",
  intPending: "queued",
  intFailed: "failed",
  intSent: "sent",
  intReceived: "received",
  readBy: { ai: "Read by an AI model (Gemini), confidence", rules: "Read by rules (fallback)" },
  readByShort: "Rules",
  intAnswered: "answered",
  intEvents: "Events to the ERP",
  intInbox: "Received texts",
  intNone: "Changes show up here once someone is marked absent.",
  intInboxNone: "No messages yet.",
  intApi: "API description (OpenAPI)",
  intRetryAll: (n: number) => `Try again (${n})`,
  attemptsN: (n: number) => (n === 1 ? "1 attempt" : `${n} attempts`),
  inResult: { sick: (a: number, o: number) => `Sick · ${a}/${o} covered`, unclear: "Not recognised · manual", unknownSender: "Unknown number", already: "Already absent" },
  customerView: "Customer view",
  cpHello: (n: string) => `Hi ${n}!`,
  cpLeadSub: "Your regular cleaner can't make it. We suggest:",
  cpLeadResched: "We couldn't find a substitute, so we suggest a new time:",
  cpWas: (d: string, t: string) => `The agreed time was ${d} at ${t}`,
  cpKnows: (n: number) => `Has cleaned your home ${n} ${n === 1 ? "time" : "times"}`,
  cpNewCleaner: "New cleaner for your home",
  cpAccept: "That works",
  cpDecline: "Doesn't work",
  cpAccepted: "Thank you! The time is confirmed.",
  cpDeclined: "Thanks for letting us know. We'll contact you to agree on a new time.",
  cpClosed: "This suggestion can no longer be answered.",
  cpNotFound: "This link is not valid.",
  cpError: "Your answer could not be saved. Please try again.",
  cpLoading: "Loading…",
  cpFooter: "Fictional demo · not a real customer message",
  cpLeadHomeSick: "Thanks for letting us know. We moved the visit to a new time:",
  cpInfo: "Nothing to do. The cleaner comes as agreed.",
  cpSickTitle: "Flu at home?",
  cpSickText: "To protect our cleaners, a visit is moved if someone at home has flu symptoms. You get a new time right away.",
  cpSickBtn: "Someone is ill, move the visit",
  cpSickAsk: "Move the visit to the next free time?",
  cpSickYes: "Move the visit",
  cpCancel: "Cancel",
  cpFbTitle: "How did the cleaning go?",
  cpFbLead: (c: string, d: string) => `${c} cleaned your home on ${d}.`,
  cpFbRating: "Rating",
  cpFbStar: (n: number) => `${n} / 5`,
  cpFbMissed: "Was anything left undone?",
  cpAreas: { keittio: "Kitchen", kylpyhuone: "Bathroom", lattiat: "Floors", polyt: "Dusting", muu: "Other" },
  cpFbComment: "Details (optional)",
  cpFbSend: "Send feedback",
  cpFbDeadline: (d: string, tm: string) => `Answer by ${d} at ${tm}. We fix shortcomings free of charge when told within 24 hours.`,
  cpFbThanks: "Thanks for the feedback!",
  cpFbFix: (d: string, tm: string, c: string) => `We booked a fix visit on ${d} at ${tm} with ${c}. It is free of charge.`,
  cpFbGood: "Glad to hear everything went well.",
  cpFbClosed: "The 24-hour feedback window has closed. Please contact customer service.",
  s5Survey: (n: number) => `Send quality survey (${n})`,
  s5SurveyHint: "In production the survey goes out automatically when the visit ends. The customer has 24 h to report shortcomings.",
  fbSent: "Survey sent",
  fbRated: (r: number) => `Rated ${r}/5`,
  fbFix: (d: string) => `Fix visit ${d}`,
  fixShort: "Fix visit",
  replyHomeSick: "Illness at home",
};

/* ---------- text builders ---------- */

// oxlint-disable-next-line react/only-export-components -- a context module exports its value builder and hook next to the provider
export function makeT(lang: Lang) {
  const d = lang === "fi" ? fi : en;
  const date = (iso: string) => fmtDate(iso, lang);
  const time = (m: number) => fmtTime(m, lang);
  const hrs = (h: number) => fmtHours(h, lang);
  const eur = (n: number) => (lang === "fi" ? `${n.toFixed(2).replace(".", ",")} €` : `€${n.toFixed(2)}`);

  const reason = (r: Reason): string => {
    switch (r.code) {
      case "knows": return lang === "fi" ? `Tuntee kodin (${r.n} ${r.n === 1 ? "käynti" : "käyntiä"})` : `Knows the home (${r.n} ${r.n === 1 ? "visit" : "visits"})`;
      case "newHome": return lang === "fi" ? "Ei aiempia käyntejä tässä kodissa" : "Has not been to this home before";
      case "drive": return lang === "fi" ? `Ajomatka ${hrs(r.km)} km · ${r.min} min · noin ${eur(r.eur)}` : `Drive ${hrs(r.km)} km · ${r.min} min · about ${eur(r.eur)}`;
      case "startSame": return lang === "fi" ? `Aloitus sovitusti klo ${time(r.time)}` : `Starts as agreed at ${time(r.time)}`;
      case "startSlide": return lang === "fi" ? `Aloitus klo ${time(r.time)} (${signed(r.shift)} min, liukuman sisällä)` : `Starts at ${time(r.time)} (${signed(r.shift)} min, within the 30-min slide)`;
      case "startConfirm": return lang === "fi" ? `Aloitus klo ${time(r.time)} (${signed(r.shift)} min): vahvista asiakkaalta` : `Starts at ${time(r.time)} (${signed(r.shift)} min): confirm with customer`;
      case "hours": return lang === "fi" ? `Viikkotunnit ${hrs(r.h)}/${hrs(r.max)} h` : `Weekly hours ${hrs(r.h)}/${hrs(r.max)} h`;
      case "key": return lang === "fi" ? "Avain noudettava toimistolta" : "Key must be picked up from the office";
    }
  };

  /** A two-word version for chips; the full reason goes in the tooltip. */
  const rejectShort = (r: RejectReason): string => {
    switch (r.code) {
      case "absent": return lang === "fi" ? "Poissa" : "Away";
      case "skill": return lang === "fi" ? "Ei koulutusta" : "Not trained";
      case "allergy": return lang === "fi" ? `Allergia: ${PET.fi[r.pet]}` : `Allergy: ${PET.en[r.pet]}`;
      case "hoursFull": return lang === "fi" ? `Tunnit ${hrs(r.h)}/${hrs(r.max)}` : `Hours ${hrs(r.h)}/${hrs(r.max)}`;
      case "noTime": return lang === "fi" ? "Ei vapaata aikaa" : "No free time";
    }
  };

  const reject = (r: RejectReason): string => {
    switch (r.code) {
      case "absent": return lang === "fi" ? "Poissa (sairas tai lomalla)" : "Absent (sick or on holiday)";
      case "skill": return SKILL_MISSING[lang][r.service];
      case "allergy": return lang === "fi" ? `Allergia: ${PET.fi[r.pet]}` : `Allergic to ${PET.en[r.pet]}s`;
      case "hoursFull": return lang === "fi" ? `Viikkotunnit täynnä (${hrs(r.h)}/${hrs(r.max)} h)` : `Weekly hours full (${hrs(r.h)}/${hrs(r.max)} h)`;
      case "noTime": return lang === "fi" ? "Ei vapaata aikaa ajomatkoineen" : "No free time, travel included";
    }
  };

  const log = (e: LogEvent): string => {
    switch (e.k) {
      case "sick": {
        const span = e.from === e.to ? date(e.from) : `${date(e.from)}–${date(e.to)}`;
        const holiday = e.reason === "loma";
        return lang === "fi"
          ? `${e.cleaner} merkitty ${holiday ? "lomalle" : "sairaaksi"} ${span} ${e.opened} käyntiä avattiin tuurattavaksi.`
          : `${e.cleaner} marked ${holiday ? "on holiday" : "sick"} ${span}. ${e.opened} visits opened for a substitute.`;
      }
      case "undo":
        return lang === "fi" ? `${e.cleaner}: sairausmerkintä peruttu. ${e.back} avointa käyntiä palasi hänelle; jo tuuratut käynnit pysyvät ennallaan.` : `${e.cleaner}: sick mark undone. ${e.back} open visits went back to them; visits already covered stay as they are.`;
      case "assign": {
        const flag = e.confirm ? (lang === "fi" ? " Aika muuttui yli 30 min: vahvistetaan asiakkaalta." : " Time moved over 30 min: customer to confirm.") : "";
        return lang === "fi" ? `${e.customer} ${date(e.date)}: tuuraajaksi ${e.cleaner}, klo ${time(e.start)}.${flag}` : `${e.customer} ${date(e.date)}: ${e.cleaner} substitutes at ${time(e.start)}.${flag}`;
      }
      case "resched":
        return lang === "fi" ? `${e.customer}: käynti siirretty ${date(e.from)} → ${date(e.to)} klo ${time(e.start)}, ${e.cleaner}. Odottaa asiakkaan vahvistusta.` : `${e.customer}: visit moved ${date(e.from)} → ${date(e.to)} at ${time(e.start)}, ${e.cleaner}. Awaiting customer confirmation.`;
      case "sent":
        return lang === "fi" ? `Viesti asiakkaalle ${e.customer} merkitty lähetetyksi.` : `Message to ${e.customer} marked as sent.`;
      case "auto":
        return lang === "fi"
          ? `Automaattinen täyttö ${date(e.date)}: ${e.assigned} käynnille valittiin tuuraaja${e.left ? `, ${e.left} tarvitsee uuden ajan` : ""}.`
          : `Auto-fill ${date(e.date)}: ${e.assigned} ${e.assigned === 1 ? "visit got" : "visits got"} a substitute${e.left ? `, ${e.left} ${e.left === 1 ? "needs" : "need"} a new time` : ""}.`;
      case "confirmed":
        return lang === "fi" ? `${e.customer} vahvisti uuden ajan.` : `${e.customer} confirmed the new time.`;
      case "smsRetry":
        return lang === "fi" ? `Viesti asiakkaalle ${e.customer}: yritys ${e.attempt} epäonnistui (${e.error}), yritetään uudelleen.` : `Message to ${e.customer}: attempt ${e.attempt} failed (${e.error}), retrying.`;
      case "smsSent":
        return lang === "fi" ? `Viesti asiakkaalle ${e.customer} toimitettu${e.attempts > 1 ? ` ${e.attempts}. yrityksellä` : ""}.` : `Message to ${e.customer} delivered${e.attempts > 1 ? ` on attempt ${e.attempts}` : ""}.`;
      case "smsDuplicate":
        return lang === "fi" ? `Viesti asiakkaalle ${e.customer} oli jo toimitettu, joten sitä ei lähetetty uudelleen.` : `Message to ${e.customer} was already delivered, so it was not sent again.`;
      case "smsGaveUp":
        return lang === "fi" ? `Viestiä asiakkaalle ${e.customer} ei saatu lähetettyä ${e.attempts} yrityksellä. Yritä myöhemmin uudelleen.` : `Message to ${e.customer} could not be sent in ${e.attempts} attempts. Try again later.`;
      case "undone":
        return lang === "fi" ? "Viimeisin muutos kumottiin." : "The last change was undone.";
      case "declined":
        return lang === "fi" ? `${e.customer} ei hyväksynyt muutosta. Käynti palasi avoimeksi.` : `${e.customer} declined the change. The visit is open again.`;
      case "inSick": {
        const rest = e.left ? (lang === "fi" ? `, ${e.left} tarvitsee uuden ajan` : `, ${e.left} ${e.left === 1 ? "needs" : "need"} a new time`) : "";
        return lang === "fi"
          ? `Tekstiviesti: ${e.cleaner} on sairas. Autopilotti löysi tuuraajan ${e.assigned}/${e.opened} käynnille${rest}.`
          : `Text message: ${e.cleaner} is sick. The autopilot found substitutes for ${e.assigned} of ${e.opened} visits${rest}.`;
      }
      case "inUnclear":
        return lang === "fi" ? `Tekstiviesti henkilöltä ${e.cleaner} ei ollut sairausilmoitus, joten mitään ei muutettu.` : `The text from ${e.cleaner} was not a sick report, so nothing was changed.`;
      case "inUnknown":
        return lang === "fi" ? `Tekstiviesti tuntemattomasta numerosta ${e.from} ohitettiin.` : `A text from an unknown number ${e.from} was ignored.`;
      case "homeSick":
        return lang === "fi" ? `${e.customer}: kotona sairautta, käynti siirtyi ${date(e.date)} klo ${time(e.start)} (${e.cleaner}). Odottaa asiakkaan vahvistusta.` : `${e.customer}: illness at home, the visit moved to ${date(e.date)} at ${time(e.start)} (${e.cleaner}). Awaiting the customer's confirmation.`;
      case "feedbackSent":
        return lang === "fi" ? `Laatukysely lähetetty ${e.n} asiakkaalle.` : `Quality survey sent to ${e.n} ${e.n === 1 ? "customer" : "customers"}.`;
      case "feedback":
        return e.fix
          ? (lang === "fi" ? `${e.customer} arvioi käynnin ${e.rating}/5 ja kertoi puutteista. Korjauskäynti varattu ${date(e.fix.date)} klo ${time(e.fix.start)} (${e.fix.cleaner}).` : `${e.customer} rated the visit ${e.rating}/5 and reported shortcomings. Fix visit booked for ${date(e.fix.date)} at ${time(e.fix.start)} (${e.fix.cleaner}).`)
          : (lang === "fi" ? `${e.customer} arvioi käynnin ${e.rating}/5.` : `${e.customer} rated the visit ${e.rating}/5.`);
      case "inAlready":
        return lang === "fi" ? `${e.cleaner} on jo merkitty poissaolevaksi tänään.` : `${e.cleaner} is already marked absent today.`;
      case "erpFailed":
        return lang === "fi" ? (e.n === 1 ? "Yhtä tapahtumaa ei saatu ERP:hen. Se odottaa uutta yritystä." : `${e.n} tapahtumaa ei saatu ERP:hen. Ne odottavat uutta yritystä.`) : `${e.n} ${e.n === 1 ? "event" : "events"} could not reach the ERP. ${e.n === 1 ? "It waits" : "They wait"} for a retry.`;
    }
  };

  const error = (e: ErrorEvent): string =>
    e.k === "saveFailed"
      ? (lang === "fi" ? "Muutosta ei voitu tallentaa palvelimelle, joten se peruttiin. Yritä uudelleen." : "The change could not be saved to the server, so it was undone. Please try again.")
      : e.k === "cannot"
      ? (lang === "fi" ? `${e.cleaner} ei voi ottaa käyntiä: ${reject(e.reason)}.` : `${e.cleaner} can't take the visit: ${reject(e.reason)}.`)
      : (lang === "fi" ? `Aika ei ole enää vapaana: ${reject(e.reason)}.` : `That time is no longer free: ${reject(e.reason)}.`);

  const message = (m: MessageData, url?: string): string => {
    const c = first(m.cleaner);
    if (m.kind === "feedback") {
      return lang === "fi"
        ? `Hei ${m.customer}! ${c} siivosi kotisi ${date(m.date)}. Miten onnistui? Jos jotain jäi tekemättä, kerro 24 tunnin kuluessa, niin korjaamme sen veloituksetta${url ? `: ${url}` : "."} Ystävällisin terveisin, asiakaspalvelu`
        : `Hi ${m.customer}! ${c} cleaned your home on ${date(m.date)}. How did it go? If anything was left undone, tell us within 24 hours and we'll fix it free of charge${url ? `: ${url}` : "."} Kind regards, Customer service`;
    }
    if (m.kind === "homeSick") {
      const who = m.isRegular ? (lang === "fi" ? `vakiosiivoojasi ${c}` : `your regular cleaner ${c}`) : c;
      return lang === "fi"
        ? `Hei ${m.customer}! Kiitos ilmoituksesta ja pikaista paranemista. Siirsimme käynnin ${date(m.originalDate)} uuteen aikaan ${date(m.date)} klo ${time(m.start)}, siivoojana ${who}.${url ? ` Vahvista tai pyydä muuta aikaa: ${url}` : ""} Ystävällisin terveisin, asiakaspalvelu`
        : `Hi ${m.customer}! Thanks for letting us know, and get well soon. We moved the visit on ${date(m.originalDate)} to ${date(m.date)} at ${time(m.start)}, cleaned by ${who}.${url ? ` Confirm or ask for another time: ${url}` : ""} Kind regards, Customer service`;
    }
    const sickLink = url && !m.needsConfirm ? (lang === "fi" ? ` Jos kotona on sairautta, voit siirtää käynnin: ${url}` : ` If someone at home is ill, you can move the visit: ${url}`) : "";
    if (m.kind === "sub") {
      if (lang === "fi") {
        const who = m.knows > 0 ? `${c}, joka on siivonnut kotisi aiemmin,` : c;
        const when = m.start === m.originalStart ? `sovittuun aikaan klo ${time(m.start)}` : `klo ${time(m.start)} (sovittu aika oli klo ${time(m.originalStart)})`;
        const conf = m.needsConfirm ? (url ? ` Aika muuttuu yli puoli tuntia, joten vahvistathan, sopiiko uusi aika ja oven avaus: ${url}` : " Aika muuttuu yli puoli tuntia, joten vahvistathan vastaamalla tähän viestiin, sopiiko uusi aika ja oven avaus.") : "";
        return `Hei ${m.customer}! Vakiosiivoojasi ei valitettavasti pääse ${date(m.date)} sovitulle käynnille. Kotisi siivoaa ${who} ${when}.${conf}${sickLink} Ystävällisin terveisin, asiakaspalvelu`;
      }
      const who = m.knows > 0 ? `${c}, who has cleaned your home before,` : c;
      const when = m.start === m.originalStart ? `at the agreed time, ${time(m.start)}` : `at ${time(m.start)} (the agreed time was ${time(m.originalStart)})`;
      const conf = m.needsConfirm ? (url ? ` The time changes by more than half an hour, so please confirm that the new time and door access work for you: ${url}` : " The time changes by more than half an hour, so please reply to confirm that the new time and door access work for you.") : "";
      return `Hi ${m.customer}! Unfortunately your regular cleaner can't make it to the visit on ${date(m.date)}. Your home will be cleaned by ${who} ${when}.${conf}${sickLink} Kind regards, Customer service`;
    }
    if (lang === "fi") {
      const who = m.isRegular ? `vakiosiivoojasi ${c}` : c;
      return `Hei ${m.customer}! Vakiosiivoojasi ei valitettavasti pääse ${date(m.originalDate)} sovitulle käynnille, emmekä löytäneet hänelle tuuraajaa. Ehdotamme uutta aikaa ${date(m.date)} klo ${time(m.start)}, siivoajana ${who}. ${url ? `Vahvista tai pyydä muuta aikaa: ${url}` : "Vastaathan tähän viestiin, sopiiko aika."} Ystävällisin terveisin, asiakaspalvelu`;
    }
    const who = m.isRegular ? `your regular cleaner ${c}` : c;
    return `Hi ${m.customer}! Unfortunately your regular cleaner can't make it to the visit on ${date(m.originalDate)}, and we could not find a substitute. We suggest a new time: ${date(m.date)} at ${time(m.start)}, cleaned by ${who}. ${url ? `Confirm or ask for another time: ${url}` : "Please reply to let us know if it works for you."} Kind regards, Customer service`;
  };

  return {
    ...d, date, time, hrs, eur, reason, reject, rejectShort, log, error, message,
    service: (s: ServiceType) => SERVICE[lang][s],
    pet: (p: Pet) => PET[lang][p],
    accessOf: (a: Access) => ACCESS[lang][a],
    pkgOf: (p: Customer["pkg"]) => PKG[lang][p],
  };
}

export type T = ReturnType<typeof makeT>;

const Ctx = createContext<T>(makeT("fi"));
export const I18nProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <Ctx.Provider value={makeT(lang)}>{children}</Ctx.Provider>;
// oxlint-disable-next-line react/only-export-components -- a context module exports its value builder and hook next to the provider
export const useT = () => useContext(Ctx);
