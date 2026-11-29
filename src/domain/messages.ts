import { fmtDate, fmtTime } from "./time";
import type { Customer, Visit } from "./types";

const first = (name: string) => name.split(" ")[0];

export function substituteMessage(c: Customer, v: Visit, cleanerName: string, knows: number): string {
  const who = knows > 0 ? `${first(cleanerName)}, joka on siivonnut kotisi aiemmin,` : first(cleanerName);
  const time = v.start === v.originalStart
    ? `sovittuun aikaan klo ${fmtTime(v.start)}`
    : `klo ${fmtTime(v.start)} (sovittu aika oli klo ${fmtTime(v.originalStart)})`;
  const confirm = v.needsCustomerConfirm
    ? " Aika muuttuu yli puoli tuntia, joten vahvistathan vastaamalla tähän viestiin, sopiiko uusi aika ja oven avaus."
    : "";
  return `Hei ${c.name}! Vakiosiivoojasi ei valitettavasti pääse ${fmtDate(v.date)} sovitulle käynnille. Kotisi siivoaa ${who} ${time}.${confirm} Ystävällisin terveisin, asiakaspalvelu`;
}

export function rescheduleMessage(c: Customer, v: Visit, cleanerName: string, isRegular: boolean): string {
  const who = isRegular ? `vakiosiivoojasi ${first(cleanerName)}` : first(cleanerName);
  return `Hei ${c.name}! Vakiosiivoojasi ei valitettavasti pääse ${fmtDate(v.originalDate)} sovitulle käynnille, emmekä löytäneet hänelle tuuraajaa. Ehdotamme uutta aikaa ${fmtDate(v.date)} klo ${fmtTime(v.start)}, siivoajana ${who}. Vastaathan tähän viestiin, sopiiko aika. Ystävällisin terveisin, asiakaspalvelu`;
}
