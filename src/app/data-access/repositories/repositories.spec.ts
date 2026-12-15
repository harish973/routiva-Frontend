import { TestBed } from '@angular/core/testing';
import { todayKey } from '../../core/utils/date-key';
import { habitDraft } from '../../testing/test-builders';
import { LocalDatabaseService } from '../local-storage/local-database.service';
import { CompletionRepository } from './completion.repository';
import { HabitRepository, HabitValidationError } from './habit.repository';

describe('local-first repositories', () => {
  let db: LocalDatabaseService;
  let habits: HabitRepository;
  let completions: CompletionRepository;
  let userId: string;

  beforeEach(async () => {
    TestBed.configureTestingModule({});
    db = TestBed.inject(LocalDatabaseService);
    habits = TestBed.inject(HabitRepository);
    completions = TestBed.inject(CompletionRepository);
    userId = crypto.randomUUID();
    await db.open(userId);
  });

  afterEach(async () => {
    await db.destroy(userId);
  });

  it('persists a new habit and queues it for sync in one step', async () => {
    const created = await habits.create(habitDraft({ name: '  Meditate  ' }));
    expect(created.name).toBe('Meditate');
    expect(created.syncState).toBe('pending');
    expect((await db.getAll('habits')).map((habit) => habit.id)).toEqual([created.id]);
    const outbox = await db.outboxEntries();
    expect(outbox).toHaveLength(1);
    expect(outbox[0]).toMatchObject({ entity: 'habit', entityId: created.id, operation: 'upsert' });
  });

  it('rejects invalid habits without saving anything', async () => {
    await expect(habits.create(habitDraft({ name: ' ', target: { quantity: 0, unit: '' } }))).rejects.toBeInstanceOf(
      HabitValidationError,
    );
    expect(await db.getAll('habits')).toEqual([]);
  });

  it('keeps only the latest queued change per record', async () => {
    const created = await habits.create(habitDraft());
    await habits.update(created.id, habitDraft({ name: 'Read more' }));
    await habits.update(created.id, habitDraft({ name: 'Read even more' }));
    const outbox = await db.outboxEntries();
    expect(outbox).toHaveLength(1);
    expect((outbox[0].payload as { name: string }).name).toBe('Read even more');
  });

  it('tombstones deleted habits until the server confirms', async () => {
    const created = await habits.create(habitDraft());
    await habits.delete(created.id);
    expect(habits.habits()).toEqual([]);
    const stored = await db.get('habits', created.id);
    expect(stored?.deletedAt).toBeDefined();
    expect((await db.outboxEntries())[0].operation).toBe('delete');
  });

  it('stores one completion per habit per day, however many times it is tapped', async () => {
    const habit = await habits.create(habitDraft());
    const today = todayKey();
    await completions.complete(habit, today);
    await completions.complete(habit, today);
    await completions.complete(habit, today);
    expect(await db.getAll('completions')).toHaveLength(1);
    expect(completions.completedDates(habit.id).has(today)).toBe(true);
  });

  it('undoes a completion and can complete it again', async () => {
    const habit = await habits.create(habitDraft());
    const today = todayKey();
    await completions.complete(habit, today);
    await completions.undo(habit.id, today);
    expect(completions.completedDates(habit.id).has(today)).toBe(false);
    await completions.complete(habit, today);
    expect(completions.completedDates(habit.id).has(today)).toBe(true);
  });

  it('tracks partial progress for quantity habits', async () => {
    const habit = await habits.create(habitDraft({ target: { quantity: 3, unit: 'glasses' } }));
    const today = todayKey();
    await completions.increment(habit, today);
    expect(completions.get(habit.id, today)).toMatchObject({ quantity: 1, completed: false });
    await completions.increment(habit, today);
    await completions.increment(habit, today);
    await completions.increment(habit, today);
    expect(completions.get(habit.id, today)).toMatchObject({ quantity: 3, completed: true });
  });

  it('refuses completions for future days', async () => {
    const habit = await habits.create(habitDraft());
    await expect(completions.complete(habit, '2999-01-01')).rejects.toThrow();
  });

  it('keeps each account’s data in a separate database', async () => {
    await habits.create(habitDraft());
    const otherUser = crypto.randomUUID();
    await db.open(otherUser);
    expect(await db.getAll('habits')).toEqual([]);
    await db.destroy(otherUser);
  });
});
