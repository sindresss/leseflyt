import type { BookId, PlanTemplate, PlanTemplatePrompt, PlanTemplateTask, TimeSlot } from './types';

export const PLAN_TEMPLATE_VERSION = 1;
export const PLAN_DURATION_DAYS = 77;
export const CANONICAL_TASK_COUNT = 90;
export const CANONICAL_REFLECTION_FIELD_COUNT = 22;
export const CANONICAL_REFLECTION_OCCASION_COUNT = 10;
export const WEEK_EIGHT_OBSERVATION =
  'Legg bare merke til hvordan Stevens omtaler plikt, verdighet og profesjonalitet.';

const weekdayNames = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;

function offset(week: number, weekday: number): number {
  return (week - 1) * 7 + weekday;
}

function task(
  week: number,
  weekday: number,
  bookId: BookId,
  plannedStart: number,
  plannedEnd: number,
  timeSlot: TimeSlot = 'evening',
): PlanTemplateTask {
  const phase = week <= 3 ? 1 : week <= 7 ? 2 : 3;
  const bookKey =
    bookId === 'wine-route'
      ? 'wine'
      : bookId === 'good-enough-job'
        ? 'good-job'
        : bookId === 'rest-of-day'
          ? 'rest'
          : bookId;
  return {
    key: `w${String(week).padStart(2, '0')}-${weekdayNames[weekday] ?? `d${weekday + 1}`}-${bookKey}`,
    bookId,
    phase,
    week,
    dayIndex: offset(week, weekday),
    targetUnits: plannedEnd - plannedStart + 1,
    plannedStart,
    plannedEnd,
    timeSlot,
  };
}

function reflection(
  key: string,
  groupId: string,
  week: number,
  weekday: number,
  bookIds: BookId[],
  text: string,
  label?: string,
): PlanTemplatePrompt {
  return {
    key,
    groupId,
    bookIds,
    phase: week <= 3 ? 1 : week <= 7 ? 2 : 3,
    week,
    dayIndex: offset(week, weekday),
    text,
    label,
    kind: 'reflection',
  };
}

function buildTasks(): PlanTemplateTask[] {
  return [
    // Fase 1, uke 1–3: Transitions og Vinboken.
    task(1, 0, 'transitions', 1, 18),
    task(1, 1, 'transitions', 19, 36),
    task(1, 2, 'wine-route', 1, 24),
    task(1, 3, 'transitions', 37, 54),
    task(1, 5, 'wine-route', 25, 48),
    task(1, 6, 'transitions', 55, 72),

    task(2, 0, 'transitions', 73, 90),
    task(2, 1, 'transitions', 91, 108),
    task(2, 2, 'wine-route', 49, 72),
    task(2, 3, 'transitions', 109, 126),
    task(2, 5, 'wine-route', 73, 96),
    task(2, 6, 'transitions', 127, 144),

    task(3, 0, 'transitions', 145, 164),
    task(3, 1, 'transitions', 165, 184),
    task(3, 2, 'wine-route', 97, 120),
    task(3, 3, 'transitions', 185, 204),
    task(3, 5, 'wine-route', 121, 144),
    task(3, 6, 'transitions', 205, 224),

    // Fase 2, uke 4–7: The Good Enough Job og Vinboken.
    task(4, 0, 'good-enough-job', 1, 17),
    task(4, 1, 'wine-route', 145, 162),
    task(4, 2, 'good-enough-job', 18, 34),
    task(4, 3, 'good-enough-job', 35, 51),
    task(4, 5, 'wine-route', 163, 180),
    task(4, 6, 'good-enough-job', 52, 68),

    task(5, 0, 'good-enough-job', 69, 85),
    task(5, 1, 'wine-route', 181, 198),
    task(5, 2, 'good-enough-job', 86, 102),
    task(5, 3, 'good-enough-job', 103, 119),
    task(5, 5, 'wine-route', 199, 216),
    task(5, 6, 'good-enough-job', 120, 136),

    task(6, 0, 'good-enough-job', 137, 153),
    task(6, 1, 'wine-route', 217, 234),
    task(6, 2, 'good-enough-job', 154, 170),
    task(6, 3, 'good-enough-job', 171, 187),
    task(6, 5, 'wine-route', 235, 252),
    task(6, 6, 'good-enough-job', 188, 204),

    task(7, 0, 'good-enough-job', 205, 221),
    task(7, 1, 'wine-route', 253, 270),
    task(7, 2, 'good-enough-job', 222, 238),
    task(7, 3, 'good-enough-job', 239, 255),
    task(7, 5, 'wine-route', 271, 288),
    task(7, 6, 'good-enough-job', 256, 272),

    // Fase 3, uke 8–11: én morgentekst hver dag og roman fem kvelder i uken.
    ...Array.from({ length: 28 }, (_, index) => {
      const week = 8 + Math.floor(index / 7);
      const weekday = index % 7;
      return task(week, weekday, 'meditations', index + 1, index + 1, 'morning');
    }),

    task(8, 0, 'rest-of-day', 1, 13),
    task(8, 1, 'rest-of-day', 14, 26),
    task(8, 3, 'rest-of-day', 27, 39),
    task(8, 4, 'rest-of-day', 40, 52),
    task(8, 6, 'rest-of-day', 53, 65),

    task(9, 0, 'rest-of-day', 66, 78),
    task(9, 1, 'rest-of-day', 79, 91),
    task(9, 3, 'rest-of-day', 92, 104),
    task(9, 4, 'rest-of-day', 105, 117),
    task(9, 6, 'rest-of-day', 118, 130),

    task(10, 0, 'rest-of-day', 131, 143),
    task(10, 1, 'rest-of-day', 144, 156),
    task(10, 3, 'rest-of-day', 157, 169),
    task(10, 4, 'rest-of-day', 170, 182),
    task(10, 6, 'rest-of-day', 183, 195),

    task(11, 0, 'rest-of-day', 196, 207),
    task(11, 1, 'rest-of-day', 208, 219),
    task(11, 3, 'rest-of-day', 220, 231),
    task(11, 4, 'rest-of-day', 232, 243),
    task(11, 6, 'rest-of-day', 244, 256),
  ];
}

function buildPrompts(): PlanTemplatePrompt[] {
  const prompts: PlanTemplatePrompt[] = [
    reflection(
      'w01-thread',
      'week-01',
      1,
      6,
      ['transitions'],
      'Det jeg kjenner mest igjen fra denne uken, er …',
    ),
    reflection(
      'w02-moving-on',
      'week-02',
      2,
      6,
      ['transitions'],
      'Noe jeg kanskje har forsøkt å komme meg for raskt videre fra, er …',
    ),
    reflection(
      'w03-letting-go',
      'week-03',
      3,
      6,
      ['transitions'],
      'Det jeg nå gir slipp på, er …',
      'Det jeg gir slipp på',
    ),
    reflection(
      'w03-unresolved',
      'week-03',
      3,
      6,
      ['transitions'],
      'Det som fortsatt er uavklart, er …',
      'Det som er uavklart',
    ),
    reflection(
      'w03-not-yet',
      'week-03',
      3,
      6,
      ['transitions'],
      'Det jeg ikke trenger å bestemme ennå, er …',
      'Det som kan vente',
    ),
    reflection(
      'w04-work-gave-took',
      'week-04',
      4,
      6,
      ['good-enough-job'],
      'Arbeidet mitt har gitt meg …, men det har også tatt …',
    ),
    reflection(
      'w05-space',
      'week-05',
      5,
      6,
      ['good-enough-job'],
      'En side ved meg som har fått for liten plass utenfor arbeid, er …',
    ),
    reflection(
      'w06-good-life',
      'week-06',
      6,
      6,
      ['good-enough-job'],
      'Et godt liv for meg kan inneholde arbeid, men må også inneholde …',
    ),
  ];

  for (let index = 1; index <= 3; index += 1) {
    prompts.push(
      reflection(
        `w07-more-${index}`,
        'week-07',
        7,
        6,
        ['good-enough-job'],
        'Tre ting jeg ønsker mer av i livet',
        `Mer av ${index}`,
      ),
    );
  }
  for (let index = 1; index <= 3; index += 1) {
    prompts.push(
      reflection(
        `w07-less-${index}`,
        'week-07',
        7,
        6,
        ['good-enough-job'],
        'Tre ting jeg ønsker mindre av',
        `Mindre av ${index}`,
      ),
    );
  }
  prompts.push(
    reflection(
      'w07-curiosity',
      'week-07',
      7,
      6,
      ['good-enough-job'],
      'Én ting jeg er nysgjerrig på, uten at den trenger å bli et prosjekt',
      'Nysgjerrig på',
    ),
    reflection(
      'w09-loyalty',
      'week-09',
      9,
      6,
      ['rest-of-day'],
      'Det jeg oppfatter som verdifull lojalitet, er …, mens lojalitet som går for langt, er …',
    ),
    reflection(
      'w10-uncertain-action',
      'week-10',
      10,
      6,
      ['rest-of-day', 'meditations'],
      'Noe jeg kan gjøre uten først å være helt sikker, er …',
    ),
  );

  const finalPrompts = [
    'Det jeg har gitt mer slipp på, er …',
    'Det jeg ikke lenger trenger å bevise, er …',
    'Det jeg ønsker å beskytte mer plass til, er …',
    'Det jeg fortsatt ikke vet, men kan leve med å ikke vite, er …',
    'Det neste lille steget som virker ekte – ikke bare fornuftig – er …',
  ];
  finalPrompts.forEach((text, index) => {
    prompts.push(
      reflection(
        `w11-final-${index + 1}`,
        'week-11',
        11,
        6,
        ['rest-of-day', 'meditations'],
        text,
        `Sluttrefleksjon ${index + 1}`,
      ),
    );
  });

  return prompts;
}

export const CANONICAL_PLAN_TEMPLATE: PlanTemplate = {
  version: PLAN_TEMPLATE_VERSION,
  durationDays: PLAN_DURATION_DAYS,
  tasks: buildTasks(),
  prompts: buildPrompts(),
  flexDayOffsets: Array.from({ length: 7 }, (_, index) => index * 7 + 4),
};

export function getCanonicalTemplate(): PlanTemplate {
  return structuredClone(CANONICAL_PLAN_TEMPLATE);
}
