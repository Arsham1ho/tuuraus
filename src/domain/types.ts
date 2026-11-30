export type ServiceType = "kotisiivous" | "ikkunanpesu" | "muuttosiivous";
export type Pet = "koira" | "kissa";
export type Access = "asiakas avaa" | "avain toimistolla" | "avainboksi";

export interface Point {
  lat: number;
  lng: number;
}

export interface Cleaner {
  id: string;
  name: string;
  homeDistrict: string;
  home: Point;
  skills: ServiceType[];
  allergies: Pet[];
  maxWeeklyHours: number;
  /** Made-up mobile number; incoming text messages are matched to the cleaner by it. */
  phone: string;
  /** Optional photo URL; without it the UI shows a placeholder. */
  photo?: string;
}

export interface Customer {
  id: string;
  name: string;
  district: string;
  location: Point;
  pets: Pet[];
  access: Access;
  regularCleanerId: string;
  pkg: "Kevyt" | "Perus" | "Premium";
  photo?: string;
}

export type VisitStatus = "suunniteltu" | "avoin" | "tuurattu" | "siirretty";

export interface Visit {
  id: string;
  customerId: string;
  /** Who does the visit now. null while the visit has no cleaner. */
  cleanerId: string | null;
  /** Who the visit was planned for originally. Used to undo a sick mark. */
  plannedCleanerId: string;
  date: string; // ISO date, e.g. "2026-12-07"
  start: number; // minutes from midnight
  originalStart: number;
  originalDate: string;
  durationMin: number;
  service: ServiceType;
  status: VisitStatus;
  needsCustomerConfirm: boolean;
  /** Estimated driving cost of the substitute, saved when one is chosen. */
  driveCost?: DriveCost;
  /** Moved because someone at the customer's home was sick (reported from the customer's link). */
  homeSick?: boolean;
  /** A free extra visit that fixes what the customer reported missing after visit `fixFor`. */
  fixFor?: string;
  /** The customer's answer to the quality survey after the visit. */
  feedback?: Feedback;
}

/** Parts of the home a customer can say were left undone. */
export const AREAS = ["keittio", "kylpyhuone", "lattiat", "polyt", "muu"] as const;
export type Area = (typeof AREAS)[number];

export interface Feedback {
  rating: number; // 1-5
  missed: Area[];
  comment?: string;
}

export interface DriveCost {
  km: number;
  min: number;
  eur: number;
}

export interface Absence {
  cleanerId: string;
  from: string; // inclusive ISO date
  to: string; // inclusive ISO date
  reason: "sairas" | "loma";
}

/** How many times each cleaner has cleaned each home before: history[customerId][cleanerId]. */
export type History = Record<string, Record<string, number>>;

export interface World {
  cleaners: Cleaner[];
  customers: Customer[];
  visits: Visit[];
  absences: Absence[];
  history: History;
}

export interface Weights {
  knowsHomeBase: number;
  knowsHomePerVisit: number;
  knowsHomeMax: number;
  shortDriveMax: number;
  shortDriveZeroKm: number;
  startUnchanged: number;
  startWithinSlide: number;
  hoursBalanceMax: number;
}
