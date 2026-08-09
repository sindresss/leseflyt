import Dexie, { type Table } from 'dexie';

import type {
  Book,
  BookmarkEvent,
  PlanAdjustment,
  PlanInstance,
  ReadingSession,
  ReadingTask,
  ReflectionEntry,
  ReflectionPrompt,
  TaskEvent,
  UserSettings,
} from '../domain/types';

export const DEFAULT_DATABASE_NAME = 'leseflyt';

/**
 * IndexedDB is the durable source of truth. The indexes here are limited to
 * real application queries; no React or query-cache state is persisted.
 */
export class LeseflytDatabase extends Dexie {
  settings!: Table<UserSettings, UserSettings['id']>;
  books!: Table<Book, Book['id']>;
  plan!: Table<PlanInstance, PlanInstance['id']>;
  tasks!: Table<ReadingTask, ReadingTask['id']>;
  sessions!: Table<ReadingSession, ReadingSession['id']>;
  bookmarks!: Table<BookmarkEvent, BookmarkEvent['id']>;
  taskEvents!: Table<TaskEvent, TaskEvent['id']>;
  reflectionPrompts!: Table<ReflectionPrompt, ReflectionPrompt['id']>;
  reflectionEntries!: Table<ReflectionEntry, ReflectionEntry['id']>;
  planAdjustments!: Table<PlanAdjustment, PlanAdjustment['id']>;

  constructor(name = DEFAULT_DATABASE_NAME) {
    super(name);

    this.version(1).stores({
      settings: 'id, updatedAt',
      books: 'id, updatedAt',
      plan: 'id, updatedAt',
      tasks:
        'id, &templateKey, bookId, scheduledDate, originalDate, status, kind, [scheduledDate+timeSlot], updatedAt',
      sessions:
        'id, taskId, bookId, state, activityDate, startedAt, updatedAt, [bookId+activityDate]',
      bookmarks: 'id, bookId, sessionId, effectiveAt, [bookId+effectiveAt]',
      taskEvents: 'id, taskId, date, type, sessionId, createdAt',
      reflectionPrompts:
        'id, &templateKey, groupId, scheduledDate, originalDate, [scheduledDate+groupId]',
      reflectionEntries: 'id, &promptId, writtenDate, updatedAt',
      planAdjustments: 'id, createdAt, inverseOf',
    });
  }

  get domainTables() {
    return [
      this.settings,
      this.books,
      this.plan,
      this.tasks,
      this.sessions,
      this.bookmarks,
      this.taskEvents,
      this.reflectionPrompts,
      this.reflectionEntries,
      this.planAdjustments,
    ] as const;
  }
}
