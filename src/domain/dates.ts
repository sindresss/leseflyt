import { TZDate } from '@date-fns/tz';

import type { Instant, LocalDate, LocalTime } from './types';

export const DEFAULT_TIME_ZONE = 'Europe/Oslo';

const LOCAL_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const LOCAL_TIME_PATTERN = /^([01]\d|2[0-3]):([0-5]\d)$/;

export interface LocalDateParts {
  year: number;
  month: number;
  day: number;
}

export function parseLocalDate(value: LocalDate): LocalDateParts {
  const match = LOCAL_DATE_PATTERN.exec(value);
  if (!match) {
    throw new RangeError(`Ugyldig kalenderdato: ${value}`);
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new RangeError(`Ugyldig kalenderdato: ${value}`);
  }

  return { year, month, day };
}

export function assertLocalDate(value: string): asserts value is LocalDate {
  parseLocalDate(value);
}

export function parseLocalTime(value: LocalTime): { hour: number; minute: number } {
  const match = LOCAL_TIME_PATTERN.exec(value);
  if (!match) {
    throw new RangeError(`Ugyldig klokkeslett: ${value}`);
  }
  return { hour: Number(match[1]), minute: Number(match[2]) };
}

export function formatLocalDate(parts: LocalDateParts): LocalDate {
  const { year, month, day } = parts;
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    throw new RangeError('Kan ikke formatere en ugyldig kalenderdato');
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function localDateOrdinal(value: LocalDate): number {
  const { year, month, day } = parseLocalDate(value);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

export function addDays(value: LocalDate, amount: number): LocalDate {
  if (!Number.isInteger(amount)) {
    throw new RangeError('Antall dager må være et heltall');
  }
  const { year, month, day } = parseLocalDate(value);
  const next = new Date(Date.UTC(year, month - 1, day + amount));
  return formatLocalDate({
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  });
}

export function differenceInCalendarDays(later: LocalDate, earlier: LocalDate): number {
  return localDateOrdinal(later) - localDateOrdinal(earlier);
}

export function compareLocalDates(left: LocalDate, right: LocalDate): number {
  return Math.sign(differenceInCalendarDays(left, right));
}

/** ISO weekday, Monday = 1 and Sunday = 7. */
export function isoWeekday(value: LocalDate): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const { year, month, day } = parseLocalDate(value);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return (weekday === 0 ? 7 : weekday) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export function startOfIsoWeek(value: LocalDate): LocalDate {
  return addDays(value, 1 - isoWeekday(value));
}

export function nextOrSameMonday(value: LocalDate): LocalDate {
  return addDays(value, (8 - isoWeekday(value)) % 7);
}

export function isWithinInclusive(value: LocalDate, start: LocalDate, end: LocalDate): boolean {
  return compareLocalDates(value, start) >= 0 && compareLocalDates(value, end) <= 0;
}

export function maxLocalDate(...values: LocalDate[]): LocalDate {
  if (values.length === 0) {
    throw new RangeError('Minst én dato er påkrevd');
  }
  return values.reduce((latest, value) => (compareLocalDates(value, latest) > 0 ? value : latest));
}

export function minLocalDate(...values: LocalDate[]): LocalDate {
  if (values.length === 0) {
    throw new RangeError('Minst én dato er påkrevd');
  }
  return values.reduce((earliest, value) =>
    compareLocalDates(value, earliest) < 0 ? value : earliest,
  );
}

export function localDateFromInstant(
  instant: Instant | Date,
  timeZone = DEFAULT_TIME_ZONE,
): LocalDate {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) {
    throw new RangeError(`Ugyldig tidspunkt: ${String(instant)}`);
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${value.year}-${value.month}-${value.day}`;
}

export function localDateTimeToInstant(
  date: LocalDate,
  time: LocalTime,
  timeZone = DEFAULT_TIME_ZONE,
): Instant {
  const { year, month, day } = parseLocalDate(date);
  const { hour, minute } = parseLocalTime(time);
  const zoned = new TZDate(year, month - 1, day, hour, minute, 0, timeZone);
  return new Date(zoned.getTime()).toISOString();
}

export function todayInTimeZone(timeZone = DEFAULT_TIME_ZONE, now: Date = new Date()): LocalDate {
  return localDateFromInstant(now, timeZone);
}

export function formatNorwegianDate(
  value: LocalDate,
  options: Intl.DateTimeFormatOptions = {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  },
): string {
  const { year, month, day } = parseLocalDate(value);
  // Noon UTC cannot cross a calendar boundary in Europe/Oslo.
  return new Intl.DateTimeFormat('nb-NO', {
    ...options,
    timeZone: DEFAULT_TIME_ZONE,
  }).format(new Date(Date.UTC(year, month - 1, day, 12)));
}
