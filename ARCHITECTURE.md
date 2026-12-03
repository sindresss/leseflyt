# Arkitektur

## Systemgrense

LESERFLYT er en statisk React-PWA. Det finnes ingen server, konto, telemetri eller tredjeparts-API. Hele produktflaten kjører i nettleseren:

```text
React-ruter og funksjonssider
          ↓
AppContext / applikasjonstjenester
          ↓
AppRepository-grensesnitt
          ↓
Dexie-adapter og atomiske IndexedDB-transaksjoner
```

UI-et leser et samlet `AppSnapshot` og kaller applikasjonshandlinger. Det åpner ikke Dexie-tabeller direkte. `AppRepository` er utskiftingspunktet dersom en annen lagringsadapter senere blir nødvendig.

## Domene og dataflyt

Den versjonerte planmalen er kanonisk: 77 kalenderdager, 90 standardoppgaver og 22 refleksjonsfelt. Onboarding lager en `PlanInstance`, daterte `ReadingTask`-objekter og `ReflectionPrompt`-objekter fra valgt startdato. Hver oppgave beholder både opprinnelig og gjeldende dato.

De viktigste vedvarende samlingene er:

- innstillinger, bøker og planinstans;
- leseoppgaver, økter, bokmerkehendelser og oppgavehendelser;
- refleksjonsprompter og svar;
- planjusteringer med før/etter-diff og invers endring.

Et bokmerke er avledet fra hendelser, ikke overskrevet økthistorikk. Når en økt opprettes, avsluttes, redigeres eller slettes, oppdateres økt, bokmerke, oppgavestatus og eventuell fortsettelsesplan i én IndexedDB-transaksjon. En transaksjonsfeil skal etterlate forrige snapshot urørt.

TanStack Query eier ingen domenetilstand. Den cacher bare `getSnapshot()` og invalideres etter en vellykket repository-operasjon. Dialoger, faner og andre flyktige valg er lokal React-state.

## Tid, status og planendring

Kalenderdatoer lagres som `YYYY-MM-DD`, lokale klokkeslett som `HH:mm` og hendelser som UTC ISO-tid. Kalenderaritmetikk skjer som kalenderdager, med `Europe/Oslo` som standard, slik at sommertid ikke flytter oppgaver.

Aktiv økttid beregnes fra lagrede start-, pause- og gjenopptakelsestidspunkt. Reacts sekundoppdatering er bare presentasjon. Det kan finnes maksimalt én aktiv eller pauset økt.

Faktisk bokmerke bestemmer fremtidige dynamiske intervaller. Et resultat klassifiseres som fullført, kort fullført eller delvis fra faktisk innhold og aktiv tid. Startbokmerket teller i innholdsprogresjon, men bare registrerte økter teller som «lest med Leseflyt».

Endring av startdato ankrer **malens dag 1** til valgt dato. «Juster resten» ankrer i stedet **første ufullførte oppgave**. Begge beregner en gjeldende planstart og flytter gjenstående oppgaver etter deres opprinnelige avstand til ankeret. Fortsettelsesoppgaver beholder skillet mellom original og gjeldende dato, også etter import. Fullførte/korte økter og skrevne refleksjoner beholder faktisk historikk. Alle endringer lagrer en eksplisitt diff; angre godtas bare så lenge ingen berørt oppgave har fått ny aktivitet.

## Import og eksport

Backupformatet har `schemaVersion`, app-/malversjon og alle vedvarende samlinger. Importen følger denne rekkefølgen:

1. parse JSON;
2. Zod-valider hele strukturen;
3. kontroller unike ID-er, referanser, posisjoner og kjent versjon;
4. presenter sammendrag og krev bekreftelse i UI;
5. erstatt alle tabeller atomisk.

Det finnes ingen merge-semantikk. CSV, Markdown og ICS er avledede, enveiskjørte eksporter. ICS bruker stabile UID-er og valgt tidssone, men er ikke en synkronisert kalender.

## Ruter, tilgjengelighet og PWA

`HashRouter` gjør alle sider publiserbare uten server-rewrites. Appskallet har fem hovedvalg; fokusøkten og onboarding bruker fullskjermsflater. Ruteendringer flytter fokus til hovedinnholdet. Dialoger låser og gjenoppretter fokus, Escape lukker dem, og bevegelse reduseres ved `prefers-reduced-motion`.

Vite PWA/Workbox precacher det lokale appskallet, ikoner og byggressurser. Første vellykkede nettilgang installerer service workeren; senere navigasjon og refresh kan fungere offline. En ny worker aktiveres bare etter at brukeren velger oppdatering.

Alle ni ruter lastes sammen ved oppstart. Når hovedmenyen er synlig, behøver et fanebytte derfor ingen nye programfiler – heller ikke dersom GitHub Pages akkurat har erstattet den forrige versjonen og offlinekopien ikke er klar. En uventet sidefeil får en lesbar forklaring med manuelt nytt forsøk, aldri automatisk omstart av en økt.

## Verifikasjon og drift

- Domenetester verifiserer malens summer, datoer, dynamiske intervaller, statusgrenser, fortsettelse og eksportescaping.
- Repositorytester bruker en isolert Dexie-database med `fake-indexeddb` og verifiserer transaksjoner og backup-rundtur.
- Komponenttester verifiserer semantikk, fokus og viktige UI-tilstander.
- Playwright kjører mobil Chromium, desktop Chromium og mobil WebKit, inkludert PWA/offline i Chromium.
- GitHub Actions bruker `npm ci`, Node 24 og låst `package-lock.json`.

Bygget er en statisk `dist/`-katalog. Det kreves ingen miljøvariabler eller hemmeligheter.
