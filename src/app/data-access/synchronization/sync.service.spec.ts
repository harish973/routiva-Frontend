import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { APP_ENVIRONMENT } from '../../core/configuration/app-environment';
import { ConnectivityService } from '../../core/services/connectivity.service';
import { todayKey } from '../../core/utils/date-key';
import { habitDraft } from '../../testing/test-builders';
import { ApiError, HabitDto } from '../api/api-contracts';
import { SyncApi } from '../api/sync.api';
import { LocalDatabaseService } from '../local-storage/local-database.service';
import { CompletionRepository } from '../repositories/completion.repository';
import { HabitRepository } from '../repositories/habit.repository';
import { SyncService } from './sync.service';

function fakeApi() {
  return {
    upsertHabit: vi.fn(async (request: HabitDto & { baseVersion: number }) => {
      const { baseVersion: _baseVersion, ...dto } = request;
      return { ...dto, version: request.version + 1 };
    }),
    deleteHabit: vi.fn(async () => undefined),
    completeHabit: vi.fn(async (habitId: string, request: { date: string; quantity: number; timeZone: string; completedAt: string }) => ({
      id: `${habitId}:${request.date}`,
      habitId,
      date: request.date,
      quantity: request.quantity,
      completed: true,
      timeZone: request.timeZone,
      completedAt: request.completedAt,
      updatedAt: new Date().toISOString(),
      version: 1,
    })),
    undoCompletion: vi.fn(async () => undefined),
    habitChanges: vi.fn(async () => ({ items: [] as HabitDto[], cursor: 'c1' })),
    completionChanges: vi.fn(async () => ({ items: [], cursor: 'c1' })),
    putPreferences: vi.fn(async (preferences: unknown) => preferences),
    getPreferences: vi.fn(),
  };
}

describe('SyncService', () => {
  let api: ReturnType<typeof fakeApi>;
  let db: LocalDatabaseService;
  let habits: HabitRepository;
  let completions: CompletionRepository;
  let sync: SyncService;
  const online = signal(true);
  let userId: string;

  beforeEach(async () => {
    api = fakeApi();
    online.set(true);
    TestBed.configureTestingModule({
      providers: [
        { provide: APP_ENVIRONMENT, useValue: { production: false, backendMode: 'remote', apiBaseUrl: 'https://api.test/api/v1', requestTimeoutMs: 1000 } },
        { provide: SyncApi, useValue: api },
        { provide: ConnectivityService, useValue: { online, start: async () => undefined } },
      ],
    });
    db = TestBed.inject(LocalDatabaseService);
    habits = TestBed.inject(HabitRepository);
    completions = TestBed.inject(CompletionRepository);
    sync = TestBed.inject(SyncService);
    userId = crypto.randomUUID();
    await db.open(userId);
  });

  afterEach(async () => {
    sync.stop();
    await db.destroy(userId);
  });

  it('pushes habits before their completions and marks them synced', async () => {
    const habit = await habits.create(habitDraft());
    await completions.complete(habit, todayKey());
    await sync.start();

    expect(api.upsertHabit.mock.invocationCallOrder[0]).toBeLessThan(api.completeHabit.mock.invocationCallOrder[0]);
    expect(await db.outboxEntries()).toEqual([]);
    expect((await db.get('habits', habit.id))?.syncState).toBe('synced');
    expect((await db.get('habits', habit.id))?.version).toBe(1);
  });

  it('sends each queued change with its idempotency key', async () => {
    const habit = await habits.create(habitDraft());
    const [entry] = await db.outboxEntries();
    await sync.start();
    expect(api.upsertHabit).toHaveBeenCalledWith(expect.objectContaining({ id: habit.id, baseVersion: 0 }), entry.id);
  });

  it('keeps local data and backs off when the server is unreachable', async () => {
    api.upsertHabit.mockRejectedValue(new ApiError(0, 'Could not reach the server.'));
    const habit = await habits.create(habitDraft());
    await sync.start();

    const [entry] = await db.outboxEntries();
    expect(entry.attempts).toBe(1);
    expect(Date.parse(entry.nextAttemptAt)).toBeGreaterThan(Date.now());
    expect(await db.get('habits', habit.id)).toBeDefined();
    expect(sync.status()).toMatchObject({ kind: 'error', pending: 1 });
  });

  it('does not contact the server while offline', async () => {
    online.set(false);
    await habits.create(habitDraft());
    await sync.start();
    expect(api.upsertHabit).not.toHaveBeenCalled();
    expect(sync.status()).toEqual({ kind: 'offline', pending: 1 });
  });

  it('records a conflict and keeps the server copy when the server has a newer version', async () => {
    const habit = await habits.create(habitDraft({ name: 'Local name' }));
    const serverCopy = { ...habit, name: 'Server name', version: 5, syncState: undefined };
    api.upsertHabit.mockRejectedValue(new ApiError(409, 'Conflict', { current: serverCopy }));
    await sync.start();

    expect((await db.get('habits', habit.id))?.name).toBe('Server name');
    expect(sync.conflicts()).toHaveLength(1);
    expect((sync.conflicts()[0].localCopy as HabitDto).name).toBe('Local name');
  });

  it('can re-apply the local copy after a conflict', async () => {
    const habit = await habits.create(habitDraft({ name: 'Local name' }));
    api.upsertHabit.mockRejectedValueOnce(
      new ApiError(409, 'Conflict', { current: { ...habit, name: 'Server name', version: 5 } }),
    );
    await sync.start();
    await sync.resolveConflict(sync.conflicts()[0].id, 'mine');
    await sync.syncNow();

    expect(api.upsertHabit).toHaveBeenLastCalledWith(expect.objectContaining({ name: 'Local name', baseVersion: 5 }), expect.any(String));
    expect(sync.conflicts()).toEqual([]);
  });

  it('does not let pulled server data overwrite unsynced local edits', async () => {
    online.set(false);
    const habit = await habits.create(habitDraft({ name: 'Edited offline' }));
    api.habitChanges.mockResolvedValue({ items: [{ ...habit, name: 'Old server name', version: 3 }], cursor: 'c2' });
    api.upsertHabit.mockRejectedValue(new ApiError(503, 'Unavailable'));
    online.set(true);
    await sync.start();

    expect((await db.get('habits', habit.id))?.name).toBe('Edited offline');
  });

  it('applies server deletes to synced habits and their completions', async () => {
    const habit = await habits.create(habitDraft());
    await completions.complete(habit, todayKey());
    await sync.start();
    api.habitChanges.mockResolvedValue({
      items: [{ ...habit, version: 2, deletedAt: new Date().toISOString() }],
      cursor: 'c3',
    });
    await sync.syncNow();

    expect(await db.get('habits', habit.id)).toBeUndefined();
    expect(await db.getAll('completions')).toEqual([]);
  });

  it('runs concurrent sync requests as a single cycle', async () => {
    await habits.create(habitDraft());
    await sync.start();
    api.habitChanges.mockClear();
    await Promise.all([sync.syncNow(), sync.syncNow(), sync.syncNow()]);
    expect(api.habitChanges).toHaveBeenCalledTimes(1);
  });
});
