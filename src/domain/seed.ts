import { parseLocalDate } from './dates';
import type { Book, Instant, LocalDate, UserSettings } from './types';

function resolveInstant(now?: Instant): Instant {
  if (now === undefined) return new Date().toISOString();
  if (Number.isNaN(new Date(now).getTime())) {
    throw new RangeError(`Ugyldig tidspunkt: ${now}`);
  }
  return now;
}

export function createSeedBooks(now?: Instant): Book[] {
  const timestamp = resolveInstant(now);
  const shared = {
    initialPosition: 0,
    personalNotes: '',
    createdAt: timestamp,
    updatedAt: timestamp,
  } as const;

  return [
    {
      ...shared,
      id: 'transitions',
      title: 'Transitions: Making Sense of Life’s Changes',
      authors: ['William Bridges', 'Susan Bridges'],
      shortTitle: 'Transitions',
      isbn: '9780738285405',
      totalUnits: 224,
      defaultTotalUnits: 224,
      unit: 'page',
      role: 'Hovedbok i fase 1',
      visualKey: 'linen',
    },
    {
      ...shared,
      id: 'wine-route',
      title: 'Adventures on the Wine Route',
      authors: ['Kermit Lynch'],
      shortTitle: 'Vinboken',
      isbn: '9780374538538',
      totalUnits: 288,
      defaultTotalUnits: 288,
      unit: 'page',
      role: 'Lystlesing og sidebok i fase 1 og 2',
      visualKey: 'clay',
    },
    {
      ...shared,
      id: 'good-enough-job',
      title: 'The Good Enough Job',
      authors: ['Simone Stolzoff'],
      shortTitle: 'The Good Enough Job',
      totalUnits: 272,
      defaultTotalUnits: 272,
      unit: 'page',
      role: 'Hovedbok i fase 2',
      visualKey: 'forest',
    },
    {
      ...shared,
      id: 'rest-of-day',
      title: 'Resten av dagen',
      authors: ['Kazuo Ishiguro'],
      shortTitle: 'Resten av dagen',
      isbn: '9788202582432',
      totalUnits: 256,
      defaultTotalUnits: 256,
      unit: 'page',
      role: 'Roman i fase 3',
      visualKey: 'ink',
    },
    {
      ...shared,
      id: 'meditations',
      title: 'Meditations for Mortals',
      authors: ['Oliver Burkeman'],
      shortTitle: 'Meditations for Mortals',
      totalUnits: 28,
      defaultTotalUnits: 28,
      unit: 'day',
      role: 'Daglig morgenlesing i fase 3',
      visualKey: 'sand',
    },
  ];
}

export function createDefaultSettings(planStartDate: LocalDate, now?: Instant): UserSettings {
  parseLocalDate(planStartDate);
  const timestamp = resolveInstant(now);
  return {
    id: 'settings',
    name: 'Sindre',
    locale: 'nb-NO',
    timeZone: 'Europe/Oslo',
    weekStartsOn: 1,
    planStartDate,
    preferredEveningTime: '21:15',
    preferredMorningTime: '08:00',
    preferredDurationMinutes: 30,
    theme: 'system',
    showTimeEstimates: true,
    onboardingCompleted: false,
    onboardingStep: 1,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
}
