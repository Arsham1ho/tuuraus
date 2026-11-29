<img src="public/icon-192.png" width="72" alt="Tuuraus" />

# Tuuraus – tuuraajan haku, kun siivooja sairastuu

Selaimessa toimiva minidemo siivousyrityksen päivittäiseen työnjohtoon. Tehty Kotovan Software Developer Trainee -haun ennakkotehtävää varten. Kaikki nimet ja tiedot ovat kuvitteellisia, eikä demo ole yhteydessä oikeisiin järjestelmiin.

[![CI](https://github.com/Arsham1ho/tuuraus/actions/workflows/ci.yml/badge.svg)](https://github.com/Arsham1ho/tuuraus/actions/workflows/ci.yml)

**Demo:** https://tuuraus.vercel.app · **Lähdekoodi:** https://github.com/Arsham1ho/tuuraus

## Näin kokeilet (2 min)

Sovellus ohjaa viiden vaiheen läpi:

1. **Poissaolo:** valitse Mikko Korhonen ja paina **Merkitse sairaaksi**.
2. **Käynnit:** näet kolme avautunutta käyntiä. Valitse **Käy läpi yksitellen** (tai **Täytä automaattisesti**).
3. **Tuuraajat:** Koivistolle paras tuuraaja tuntee kodin; Rantasen tuuraaja ehtii vasta 45 min myöhässä, joten asiakas vahvistaa; Lindholmille ei löydy ketään, joten ehdotetaan uutta aikaa. Katkoviiva päivänäkymässä näyttää, mihin käynti siirtyisi.
4. **Viestit:** lähetä asiakasviestit. Kokeile myös epävakaata yhteyttä.
5. **Yhteenveto:** kuka hoitaa mitäkin, ajokulut ja vahvistusta odottavat käynnit.

Jokaisen muutoksen voi kumota ilmoituksen **Kumoa**-painikkeesta. **Palauta esimerkkidata** aloittaa alusta, ja **FI / EN** vaihtaa kielen.

## Käynnistys

```bash
npm install
npm run dev        # http://localhost:5173 (selaintila, ei taustajärjestelmää)
npm run dev:api    # sama + oikea API muistissa toimivaa Postgresia vasten (pg-mem)
npm test           # yksikkötestit (Vitest)
npx playwright install chromium   # kerran
npm run e2e        # selaintestit (Playwright)
npm run build      # tuotantoversio kansioon dist/
```

Vaatii Node.js 20 tai uudemman.

## Taustajärjestelmä (API + Postgres)

Sama liiketoimintalogiikka (`src/domain`, `src/state/reducer.ts`) ajetaan sekä selaimessa että palvelimella, joten säännöt ovat yhdessä paikassa.

| Reitti | Tarkoitus |
|---|---|
| `GET /api/state` | Istunnon tilanne (käynnit, poissaolot, viestit, loki) |
| `POST /api/command` | Yksi suunnittelutoiminto, esim. `{ "action": { "type": "assign", "visitId": "…", "cleanerId": "c2" } }` |
| `POST /api/send` | Asiakasviestin lähetys simuloidun tekstiviestipalvelun kautta, uudelleenyritykset palvelimella |
| `POST /api/reset` | Uusi esimerkkidata tälle istunnolle |
| `GET /api/health` | Onko API ja tietokanta käytettävissä |

- **Jokaisella kävijällä oma hiekkalaatikko:** selain luo anonyymin istuntotunnuksen (`X-Session-Id`), joten arvioijat eivät näe toistensa muutoksia.
- **Luotettava tiedonsiirto:** jokaisella komennolla on `Idempotency-Key`; jos selain lähettää saman komennon uudelleen verkkovirheen jälkeen, se suoritetaan vain kerran. Komento ajetaan tietokantatransaktiossa, ja tekstiviestin toimitus kirjataan tauluun, joten samaa viestiä ei toimiteta kahdesti.
- **Syötteiden tarkistus:** palvelin hyväksyy vain sallitut toiminnot ja tarkistaa tunnisteet ja päivämäärät ennen tietokantaa.
- **Käyttöliittymä:** muutos näkyy heti, tallennetaan taustalla järjestyksessä, ja jos tallennus epäonnistuu, näkymä palaa viimeiseen tallennettuun tilaan. Otsikon piste kertoo tilan (vihreä = palvelimella, harmaa = selaintila).
- **Ilman tietokantaa** sovellus toimii selaintilassa, joten demo ei koskaan ole rikki.
- **Testit:** palvelinlogiikka testataan muistissa toimivaa Postgresia vasten (pg-mem), ja kaksi selaintestiä ajetaan oikeaa API:a vasten.

## Ratkaistu ongelma

Säännöllisessä kotisiivouksessa asiakkaalla on vakiosiivooja. Kun hän sairastuu aamulla, työvuorosuunnittelijan pitää nopeasti löytää jokaiselle hänen käynnilleen tuuraaja: jolla on vapaata aikaa ajomatkat huomioiden, oikea osaaminen (esim. ikkunanpesu) eikä allergiaa asiakkaan lemmikeille, ja mieluiten joka tuntee kodin ja on lähellä. Lisäksi asiakkaalle pitää ilmoittaa muutoksesta. Demo tekee haun, perustelee jokaisen ehdotuksen ja tekee asiakasviestin luonnoksen.

**Työnkulku viitenä vaiheena:** 1 poissaolo → 2 käynnit → 3 tuuraajat → 4 asiakasviestit → 5 yhteenveto. Vaihepalkista voi palata mihin tahansa vaiheeseen, ja päivänäkymä pysyy koko ajan näkyvissä.

**Yksityiskohtaisemmin:** päivänäkymä → siivooja sairaaksi → avoimet käynnit → ehdotetut tuuraajat perusteluineen ja kartalla → valinta yhdellä klikkauksella tai kaikki kerralla automaattisesti → asiakasviestin luonnos → asiakkaan vahvistus → tapahtumaloki.

**Poikkeustilanteet:**
- **Sopivaa tuuraajaa ei löydy:** järjestelmä ehdottaa uutta aikaa seuraaville arkipäiville klo 8–18, ohittaa viikonloput ja pyhäpäivät ja suosii vakiosiivoojaa.
- **Aloitus siirtyy yli 30 min:** käynti merkitään asiakkaan vahvistettavaksi, ja viesti pyytää vahvistamaan ajan ja oven avauksen.
- **Käsin valittu siivooja ei sovi:** säännöt tarkistetaan myös tallennettaessa, ja syy näytetään (esim. "Allergia: koira").
- **Asiakas ei hyväksy muutosta:** käynti palaa avoimeksi alkuperäiseen aikaansa, ja sille voi valita uuden ratkaisun.
- **Siivooja paraneekin:** sairausmerkinnän voi perua; avoimet käynnit palaavat hänelle, jo tuuratut pysyvät tuuraajalla.

## Tärkeimmät valinnat

- **Kovat säännöt suodattavat, pehmeät pisteet järjestävät.** Kovat: poissaolo, osaaminen, allergia, viikkotunnit, vapaa aika ajomatkoineen, avaimen nouto. Pehmeät: tuntee kodin, lyhyt ajomatka, aloitus ennallaan, tasainen tuntikuorma. Painot ovat yhdessä tiedostossa (`src/domain/rules.ts`), koska ne ovat liiketoimintapäätös, joka sovittaisiin suunnittelijan kanssa.
- **Säännöt julkisten sopimusehtojen mukaan:** työaika arkisin 8–18, ei pyhäpäiviä, aloitusajassa 30 min liukuma.
- **Liiketoimintalogiikka erillään käyttöliittymästä** puhtaina TypeScript-funktioina (`src/domain/`). Ne voi testata ilman käyttöliittymää ja siirtää sellaisenaan palvelimelle.
- **React + TypeScript + Vite**, ei taustajärjestelmää eikä kirjautumista: esimerkkidata syntyy selaimessa, tila tallentuu selaimen muistiin ja palautusnappi aloittaa alusta. Arvioija pääsee kokeilemaan heti.
- **Automaattinen täyttö käy vaikeimmat käynnit ensin** (vähiten mahdollisia tuuraajia), jotta helppo käynti ei vie ainoaa vaihtoehtoa vaikealta. Jokaisen valinnan jälkeen muut pisteytetään uudelleen.
- **Painot ovat säädettävissä näkymästä**, ja järjestys päivittyy heti. Säännöt omistaa suunnittelija, ei koodi.
- **Kartta piirretään demon omista koordinaateista** ilman karttapalvelua, joten tietoa ei lähde selaimesta.
- **Käytettävyys:** valitun tuuraajan paikka näkyy päivänäkymässä katkoviivana ennen vahvistusta, jokaisen muutoksen voi kumota, ja seuraava avoin käynti on aina yhden klikkauksen päässä. Esc palaa työjonoon.
- **Ulkoasu:** sama muotokieli kuin omassa PrettyGit-palvelussani (lämmin pohja, lasipinnat, pillerinapit), vaalea ja tumma teema, ja liike vain siellä, missä se selittää muutosta: tuurattu käynti liukuu avoimesta rivistä tuuraajan riville. Liike kytkeytyy pois, jos käyttöjärjestelmässä on valittu vähennetty liike.
- **Integraatioharjoitus:** tekstiviestit kulkevat selaimessa toimivan simuloidun palvelun kautta. Epävakaalla yhteydellä lähetys yrittää uudelleen kasvavin välein, eikä samaa viestiä toimiteta kahdesti (idempotenssiavain).
- **Kustannusarvio ja päiväraportti:** jokaisella ehdotuksella on ajokuluarvio, ja päivän tiedot saa CSV-tiedostona.
- **Kaksi kieltä (FI/EN):** logiikka palauttaa perustelut koodeina, ja käyttöliittymä muuttaa ne tekstiksi valitulla kielellä. Sama koskee asiakasviestejä ja tapahtumalokia.
- **Ajomatka arvioidaan** linnuntienä × 1,3, keskinopeus 30 km/h, vähintään 10 min siirtymä.

## Testaus

- **42 yksikkötestiä (Vitest)**, joista 9 palvelimelle Postgres-tietokantaa vasten, säännöille, automaattiselle täytölle, painoille, kustannuksille, raportille, viestipalvelun uudelleenyrityksille ja käännöksille: poissa oleva ei saa ehdotusta, allergia estää, ikkunanpesu vain koulutetuille, ajomatka huomioidaan, viikkotunnit eivät ylity, ei päällekkäisyyksiä, kodin tunteva sijoittuu korkeammalle, 30 min raja, uusi aika ei osu viikonloppuun, pyhäpäivään tai klo 8–18 ulkopuolelle.
- **9 selaintestiä (Playwright)**, joista 2 oikeaa API:a vasten: koko viisivaiheinen työnkulku esikatseluineen ja kumoamisineen, koko työnkulku kaikkine poikkeuksineen, automaattinen täyttö ja asiakkaan vastaus, painojen säätö, viestien lähetys epävakaalla yhteydellä, raportin lataus, tilan säilyminen ja palautus sekä kielen vaihto.
- **Käsin:** puhelimen ja tietokoneen näytöllä, näppäimistöllä, sivun päivitys.
- Käytin tekoälytyökalua (Claude Code) koodin kirjoittamisen apuna. Määrittelin säännöt itse, luin koodin ja varmistin toiminnan testeillä sekä käymällä jokaisen näkymän läpi.

## Keskeneräistä ja seuraavaksi

- Oikea reititys ajomatkoille (nyt arvio linnuntiestä).
- Asiakkaan sairastapaus sekä 14 päivän peruutussääntö laskutukseen.
- Kirjautuminen ja roolit sekä integraatio toiminnanohjausjärjestelmän kalentereihin (nyt viitetiedot tulevat esimerkkidatasta).
- Oikea tekstiviestipalvelu (nyt simuloitu palvelu selaimessa).
- Lomat ja useamman päivän poissaolot suunnitellusti etukäteen, ei vain sairastumiset.
- Painojen tallennus yrityksen asetuksiksi (nyt ne tallentuvat vain selaimeen).

## Rakenne

```
src/domain/   säännöt: types, rules, time, distance, substitutes, reschedule, messages (+ testit)
src/data/     kuvitteellinen esimerkkidata
src/state/    tila: reducer (jaettu palvelimen kanssa), selaimen tallennus ja API-asiakas
server/       tietokantakerros, istunnot, komennot, viestipalvelu (+ testit)
api/          Vercel-funktiot: state, command, send, reset, health
src/i18n.tsx  suomen- ja englanninkieliset tekstit
src/ui/       päivänäkymä, käynnin ja siivoojan paneelit
e2e/          Playwright-testit
```
