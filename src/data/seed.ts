/**
 * Made-up demo data. No real people, addresses or company data.
 * Monday 7.12.2026 is built by hand so the demo shows every case:
 * Mikko's three visits have a clear best substitute, a substitute who must
 * start more than 30 minutes late, and no possible substitute at all.
 * The other weekdays are generated from a fixed random seed.
 */
import { addDays, isWorkingDay, toMin, weekday } from "../domain/time.js";
import type { Cleaner, Customer, History, Point, ServiceType, Visit, World } from "../domain/types.js";

export const DEMO_TODAY = "2026-12-07";
const DEMO_END = "2026-12-31";

export const DISTRICTS: Record<string, Point> = {
  Lauttasaari: { lat: 60.158, lng: 24.875 },
  Ruoholahti: { lat: 60.163, lng: 24.913 },
  Kamppi: { lat: 60.168, lng: 24.931 },
  Töölö: { lat: 60.178, lng: 24.92 },
  Kallio: { lat: 60.184, lng: 24.95 },
  Kruununhaka: { lat: 60.172, lng: 24.955 },
  Arabianranta: { lat: 60.208, lng: 24.977 },
  Munkkiniemi: { lat: 60.198, lng: 24.877 },
  Pitäjänmäki: { lat: 60.222, lng: 24.862 },
  Herttoniemi: { lat: 60.195, lng: 25.03 },
  Vuosaari: { lat: 60.209, lng: 25.142 },
  Malmi: { lat: 60.251, lng: 25.011 },
  Tapiola: { lat: 60.175, lng: 24.805 },
  Leppävaara: { lat: 60.219, lng: 24.813 },
  Matinkylä: { lat: 60.16, lng: 24.74 },
  Tikkurila: { lat: 60.292, lng: 25.044 },
  Myyrmäki: { lat: 60.261, lng: 24.854 },
  Kauniainen: { lat: 60.211, lng: 24.728 },
};

const cl = (id: string, name: string, homeDistrict: string, skills: ServiceType[], allergies: Cleaner["allergies"], maxWeeklyHours: number): Cleaner =>
  ({ id, name, homeDistrict, home: DISTRICTS[homeDistrict], skills, allergies, maxWeeklyHours, phone: `+358 40 000 00${id.slice(1).padStart(2, "0")}` });

export const CLEANERS: Cleaner[] = [
  cl("c1", "Mikko Korhonen", "Kamppi", ["kotisiivous", "ikkunanpesu"], [], 37.5),
  cl("c2", "Satu Rinne", "Ruoholahti", ["kotisiivous"], [], 37.5),
  cl("c3", "Kaisa Mattila", "Töölö", ["kotisiivous"], ["kissa"], 30),
  cl("c4", "Tero Aaltonen", "Kallio", ["kotisiivous", "muuttosiivous"], [], 37.5),
  cl("c5", "Hanna Peltonen", "Munkkiniemi", ["kotisiivous", "ikkunanpesu"], ["koira"], 37.5),
  cl("c6", "Riikka Laitinen", "Tapiola", ["kotisiivous"], [], 30),
  cl("c7", "Jussi Ahonen", "Tikkurila", ["kotisiivous", "ikkunanpesu", "muuttosiivous"], [], 37.5),
  cl("c8", "Marjut Kivelä", "Herttoniemi", ["kotisiivous"], [], 37.5),
];

const cu = (id: string, name: string, district: string, regularCleanerId: string, extra: Partial<Customer> = {}): Customer =>
  ({ id, name, district, location: DISTRICTS[district], pets: [], access: "asiakas avaa", regularCleanerId, pkg: "Perus", ...extra });

// Monday customers, by hand. [customer, start, minutes, service]
type Slot = [Customer, string, number, ServiceType];
const MONDAY: Record<string, Slot[]> = {
  c1: [
    [cu("m1", "Koivisto", "Lauttasaari", "c1", { access: "avainboksi" }), "09:00", 150, "kotisiivous"],
    [cu("m2", "Rantanen", "Töölö", "c1", { pets: ["kissa"], pkg: "Premium" }), "12:30", 120, "kotisiivous"],
    [cu("m3", "Lindholm", "Munkkiniemi", "c1", { pets: ["koira"] }), "15:00", 90, "ikkunanpesu"],
  ],
  c2: [
    [cu("m4", "Heino", "Kamppi", "c2"), "12:30", 150, "kotisiivous"],
    [cu("m5", "Saari", "Ruoholahti", "c2", { pkg: "Kevyt" }), "15:30", 120, "kotisiivous"],
  ],
  c3: [
    [cu("m6", "Forsman", "Kruununhaka", "c3"), "08:30", 120, "kotisiivous"],
    [cu("m7", "Lahtinen", "Kallio", "c3", { access: "avain toimistolla" }), "15:00", 120, "kotisiivous"],
  ],
  c4: [
    [cu("m8", "Saarinen", "Kallio", "c4"), "08:00", 120, "kotisiivous"],
    [cu("m9", "Nyström", "Arabianranta", "c4", { pets: ["koira"] }), "10:30", 150, "kotisiivous"],
    [cu("m10", "Wikström", "Kallio", "c4"), "16:00", 90, "kotisiivous"],
  ],
  c5: [
    [cu("m11", "Grönlund", "Munkkiniemi", "c5"), "09:00", 120, "kotisiivous"],
    [cu("m12", "Pakarinen", "Pitäjänmäki", "c5", { pkg: "Premium" }), "11:30", 180, "kotisiivous"],
    [cu("m13", "Toivonen", "Pitäjänmäki", "c5"), "15:30", 90, "kotisiivous"],
  ],
  c6: [
    [cu("m14", "Ekholm", "Tapiola", "c6"), "08:30", 150, "kotisiivous"],
    [cu("m15", "Vainio", "Matinkylä", "c6", { pets: ["kissa"] }), "11:30", 150, "kotisiivous"],
    [cu("m16", "Huttunen", "Leppävaara", "c6"), "14:30", 120, "kotisiivous"],
  ],
  c7: [
    [cu("m17", "Kurki", "Tikkurila", "c7"), "08:00", 150, "kotisiivous"],
    [cu("m18", "Seppälä", "Malmi", "c7"), "11:00", 150, "kotisiivous"],
    [cu("m19", "Backman", "Tikkurila", "c7"), "14:00", 180, "muuttosiivous"],
  ],
  c8: [
    [cu("m20", "Jokela", "Vuosaari", "c8"), "12:00", 120, "kotisiivous"],
    [cu("m21", "Hakala", "Herttoniemi", "c8", { pets: ["koira"] }), "14:30", 120, "kotisiivous"],
  ],
};

/** Small deterministic random generator, so every reset gives the same data. */
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SURNAMES = ["Aro", "Blomqvist", "Eskola", "Halme", "Ikonen", "Jaakkola", "Karvonen", "Lund", "Manninen", "Nurmi",
  "Oksanen", "Pulkkinen", "Rautio", "Salonen", "Tuominen", "Uusitalo", "Vesterinen", "Wallin", "Ylönen", "Österberg",
  "Airaksinen", "Berg", "Holmström", "Kanerva", "Lepistö", "Mustonen", "Nieminen", "Paasonen", "Riihelä", "Sundqvist",
  "Tamminen", "Valtonen"];

/** Tue-Fri: each cleaner has a morning and a midday visit near home, afternoons free. */
function weekdayTemplate(): Record<number, Record<string, Slot[]>> {
  const r = rng(2026);
  const districts = Object.keys(DISTRICTS);
  const near = (home: Point) => districts.filter((d) => Math.hypot(DISTRICTS[d].lat - home.lat, (DISTRICTS[d].lng - home.lng) * 0.5) < 0.06);
  let n = 0;
  const out: Record<number, Record<string, Slot[]>> = {};
  for (const wd of [2, 3, 4, 5]) {
    out[wd] = {};
    for (const c of CLEANERS) {
      const pool = near(c.home);
      const pick = () => pool[Math.floor(r() * pool.length)];
      const pet = (): Customer["pets"] => (r() < 0.25 ? [r() < 0.5 ? "koira" : "kissa"] : []);
      const mk = (): Customer => {
        n++;
        const pets = pet().filter((p) => !c.allergies.includes(p));
        return cu(`g${n}`, SURNAMES[n % SURNAMES.length] + (n >= SURNAMES.length ? " " + String.fromCharCode(65 + Math.floor(n / SURNAMES.length)) : ""), pick(), c.id, { pets });
      };
      // Different rhythms per cleaner and day, so someone is usually free to substitute.
      const k = (CLEANERS.indexOf(c) + wd) % 4;
      const first = ["08:00", "08:30", "09:00", "10:00"][k];
      const second = ["11:00", "12:00", "13:00", "13:30"][k];
      const len1 = [120, 150, 120, 90][k];
      const len2 = [150, 120, 90, 120][k];
      out[wd][c.id] = k === 3 && wd % 2 === 0
        ? [[mk(), first, len1, "kotisiivous"]] // a lighter day now and then
        : [[mk(), first, len1, "kotisiivous"], [mk(), second, len2, "kotisiivous"]];
    }
  }
  return out;
}

export function buildWorld(): World {
  const template: Record<number, Record<string, Slot[]>> = { 1: MONDAY, ...weekdayTemplate() };
  const customers = new Map<string, Customer>();
  const visits: Visit[] = [];
  const history: History = {};

  for (let date = DEMO_TODAY; date <= DEMO_END; date = addDays(date, 1)) {
    if (!isWorkingDay(date)) continue; // 24.12. and 25.12. are skipped like in real life
    const day = template[weekday(date)];
    for (const [cleanerId, slots] of Object.entries(day)) {
      for (const [cust, start, durationMin, service] of slots) {
        customers.set(cust.id, cust);
        const s = toMin(start);
        visits.push({
          id: `v-${date}-${cust.id}`, customerId: cust.id, cleanerId, plannedCleanerId: cleanerId,
          date, start: s, originalStart: s, originalDate: date, durationMin, service,
          status: "suunniteltu", needsCustomerConfirm: false,
        });
      }
    }
  }

  // Past visits: the regular cleaner knows the home well; a few substitutes have been there too.
  for (const c of customers.values()) history[c.id] = { [c.regularCleanerId]: 20 };
  history.m1.c2 = 3; // Satu has substituted at Koivisto
  history.m2.c4 = 1;
  history.m3.c7 = 2;

  return { cleaners: CLEANERS, customers: [...customers.values()], visits, absences: [], history };
}
