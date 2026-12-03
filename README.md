# LESERFLYT

LESERFLYT er en lokal-først leseplan for fem bøker over elleve uker. Appen holder styr på faktisk bokmerke, rolige leseøkter, fleksdager, refleksjoner og omplanlegging uten konto, backend, tracking eller eksterne datakilder.

Data lagres i IndexedDB i nettleseren. Appen kan installeres som PWA og brukes offline etter én vellykket innlasting.

## Kom i gang

Krav: Node.js 24 og npm.

```bash
npm ci
npm run dev
```

Vite viser den lokale adressen i terminalen. Appen bruker hash-ruter, for eksempel `/#/i-dag`, og trenger derfor ingen rewrite-regler på en statisk vert.

Vanlige kommandoer:

```bash
npm run lint             # ESLint, ingen advarsler tillatt
npm run typecheck        # TypeScript strict
npm run test             # Vitest én gang
npm run test:coverage    # Vitest med dekning
npm run build            # typekontroll + produksjonsbygg
npm run preview          # vis dist/ lokalt
npm run test:e2e         # Playwright på Chromium og WebKit
npm run check            # lint + typer + enhetstester + bygg
npm run verify           # check + alle ende-til-ende-tester
```

Installer nettleserne før første lokale E2E-kjøring:

```bash
npx playwright install chromium webkit
```

## Produktet

- Fire onboardingsteg for startdato, eksisterende bokmerker og ønskede lesetider. Et uferdig utkast overlever refresh.
- En kanonisk plan på 77 dager med 90 leseoppgaver og 22 refleksjonsfelt.
- Normal økt, kort åtteminuttersøkt, skjult timer og manuell registrering.
- Én aktiv økt om gangen, gjenopprettet fra IndexedDB etter refresh eller lukking.
- Faktisk bokmerke styrer neste sideintervall; planlagt og faktisk progresjon blandes ikke.
- Fleksdager, enkeltflytting, bulkjustering med forhåndsvisning og betinget angre.
- Innsikt uten streak eller dømmende avviksspråk.
- JSON-backup/import, norsk CSV, refleksjoner i Markdown og et ICS-øyeblikksbilde av planen.

### Endre dato etter at du har begynt

Velg **Innstillinger → Plan og bøker → Planens startdato** for å flytte hele planens dag 1, også når du allerede har prøvelest. Forhåndsvis endringen og lagre. Leseøkter og besvarte refleksjoner blir på datoen de faktisk ble registrert. Hvis en tidligere versjon flyttet planen feil, kan du forhåndsvise den samme startdatoen på nytt uten å nullstille appen.

Vil du bare velge når du skal fortsette? Bruk **Juster resten** i Plan. Der velger du datoen for den første ufullførte oppgaven.

## Lokal lagring og sikkerhetskopi

IndexedDB er sannhetskilden. TanStack Query brukes bare som lesecache og invalideres etter mutasjoner. Import av en JSON-backup valideres før den atomisk erstatter alle eksisterende data; den flettes ikke med dem.

Nettlesere, særlig iOS under lagringspress, kan rydde nettsteddata. En nedlastet JSON-backup er derfor den sikre langtidskopien. Refleksjoner og notater sendes aldri ut av enheten av appen.

## PWA og publisering

Publisert app: [https://sindresss.github.io/leseflyt/](https://sindresss.github.io/leseflyt/)

På iPhone åpner du adressen i Safari, velger delingsknappen og deretter «Legg til på Hjem-skjermen». Åpne appen én gang på nett før du forventer at den skal fungere offline.

```bash
npm run build
npm run preview
```

`dist/` er en selvstendig statisk leveranse med relative ressurser, manifest, lokale ikoner og et Workbox-generert appskall. Publiser hele katalogen på en vilkårlig HTTPS-vert. Service workeren precacher bare egne byggressurser; appen har ingen ekstern runtime-cache.

En oppdatering vises som et valg i appen. Den tvinger ikke reload mens brukeren leser. Offline-modus krever at appen først har vært lastet én gang på nett.

## Teststrategi

Vitest dekker domene- og repositoryregler med `fake-indexeddb`. React Testing Library dekker komponentadferd. Playwright dekker onboarding, økter, fleksdag, refleksjoner, omplanlegging, dataflyt, direkte hash-ruter, offline reload, tastatur, axe og responsive størrelser.

Playwright-artifakter skrives til `output/playwright/`. CI laster opp rapport, traces og feilscreenshot når en E2E-jobb feiler.

Se [ARCHITECTURE.md](./ARCHITECTURE.md) for systemgrenser og [AGENTS.md](./AGENTS.md) for bidragsregler.

## Reelle begrensninger

- Ingen synkronisering mellom enheter, push-varsler eller kalender-synkronisering.
- ICS er et øyeblikksbilde. Eksporter på nytt etter planendringer.
- PWA-oppdateringer og vedvarende lagring er best effort og styres til slutt av nettleseren.
- Appen er norsk bokmål og bruker `Europe/Oslo` som standard, men tidssone og ukestart kan endres.
