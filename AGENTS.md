# Arbeidsregler for LESERFLYT

## Før du endrer kode

- Les `README.md` og `ARCHITECTURE.md`.
- Bruk Node 24 og `npm ci`; ikke oppgrader låste avhengigheter som en sideeffekt.
- Bevar norsk bokmål i brukerflaten og eksisterende rolige, ikke-dømmende språk.
- Sjekk arbeidskopien og ikke overskriv andres urelaterte endringer.

## Arkitekturgrenser

- Komponenter skal bruke `AppContext`/applikasjonstjenestene, aldri Dexie direkte.
- IndexedDB er sannhetskilden. TanStack Query er bare lesecache.
- Sammensatte domenemutasjoner skal være atomiske repository-transaksjoner.
- Bevar `originalDate` og `scheduledDate`, stabile malnøkler og hendelsesbasert bokmerkehistorikk.
- Bruk `YYYY-MM-DD` for kalenderdato, `HH:mm` for lokal tid og UTC ISO for øyeblikk.
- Ikke innfør backend, tracking, ekstern bokdatabase eller andre nettverksavhengigheter.

## Produktinvarianter

- Valgt startdato er alltid dag 1; ingen oppgaver fjernes ved ikke-mandag-start.
- Det finnes maksimalt én aktiv eller pauset økt.
- Dynamiske intervaller starter etter faktisk bokmerke og skal aldri gjenta eller hoppe over innhold.
- Fem sider eller åtte aktive minutter er kort fullført; mindre er delvis.
- Fullførte/korte oppgaver og faktisk historikk flyttes ikke av omplanlegging.
- Import er full validering + eksplisitt bekreftet atomisk erstatning, aldri merge.
- Refleksjoner og notater forlater ikke enheten.

## UI og tilgjengelighet

- Prioriter én tydelig hovedhandling per skjerm og behold eksisterende designtokens.
- Bruk semantiske elementer og tilgjengelige navn fremfor testspesifikke selektorer.
- Sørg for synlig fokus, korrekt dialogfokus, Escape-lukking, minst 44 × 44 px trykkflater og ingen horisontal scrolling ved 200 % zoom.
- Ikke legg sekundtellende tekst i `aria-live`.
- Respekter `prefers-reduced-motion` og begge fargetemaene.

## Tester og ferdigkriterium

Legg domenelogikk i rene tester, repositoryoppførsel i `fake-indexeddb`-tester, komponentadferd i React Testing Library og hele brukerreiser i Playwright.

Kjør minst de relevante delene under arbeid, og før levering:

```bash
npm run format:check
npm run check
npm run test:e2e
```

E2E-tester skal foretrekke roller, etiketter og synlig tekst. Artifakter hører hjemme under `output/playwright/`. Ikke legg screenshots, traces, databaser eller genererte byggfiler i git.
