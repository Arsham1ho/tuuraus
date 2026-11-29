import type { World } from "./types.js";

export interface ReportLabels {
  headers: string[];
  status: (s: string) => string;
  service: (s: "kotisiivous" | "ikkunanpesu" | "muuttosiivous") => string;
  time: (m: number) => string;
  date: (iso: string) => string;
  yes: string;
  no: string;
}

const cell = (v: string | number) => {
  const s = String(v);
  return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/**
 * The day as CSV, one row per visit: ready for Excel or another system.
 * Semicolons and a BOM so Finnish Excel opens it correctly.
 */
export function dayReportCsv(world: World, date: string, L: ReportLabels, decimal = ","): string {
  const name = (id: string | null) => world.cleaners.find((c) => c.id === id)?.name ?? "";
  const num = (n: number) => n.toFixed(2).replace(".", decimal);
  const rows = world.visits
    .filter((v) => v.date === date || v.originalDate === date)
    .sort((a, b) => a.originalStart - b.originalStart)
    .map((v) => {
      const c = world.customers.find((x) => x.id === v.customerId)!;
      return [
        L.date(v.date), L.time(v.start), c.name, c.district, L.service(v.service), name(c.regularCleanerId), name(v.cleanerId),
        L.status(v.status), v.needsCustomerConfirm ? L.yes : L.no,
        v.driveCost ? num(v.driveCost.km) : "", v.driveCost ? num(v.driveCost.eur) : "",
      ].map(cell).join(";");
    });
  return "﻿" + [L.headers.map(cell).join(";"), ...rows].join("\r\n");
}
