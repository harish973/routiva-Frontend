# Offline-first data and synchronisation

Routiva works fully without a connection. Every read comes from the device;
every write goes to the device first and is sent to the server later.

## Storage

- **IndexedDB** via the `idb` library (works in the Capacitor WebView on Android and iOS).
- One database per account: `routiva-<userId>`. Signing in as a different
  user never exposes the previous user's cached data. Signing out or deleting
  the account removes the database.
- Stores: `habits`, `completions`, `outbox`, `conflicts`, `kv` (preferences,
  unlocked achievements, challenge enrolments, sync cursors).
- Only `LocalDatabaseService` touches IndexedDB. Components use repositories and services.

## Writing

1. A repository builds the new record (`syncState: 'pending'`, fresh `updatedAt`).
2. In **one IndexedDB transaction** it writes the record *and* an outbox entry.
   A change can never be saved without being queued, or queued without being saved.
3. Older queued entries for the same record are replaced: only the latest state needs to be sent.
4. Deletes are **tombstones** (`deletedAt` set). The record is removed only after
   the server confirms, so an offline delete cannot be undone by a later pull.

## Sync cycle

Triggered after local writes (debounced 600 ms), when connectivity returns, when
the app resumes, and every 5 minutes. Concurrent triggers share one cycle.

1. **Push** queued entries in dependency order: habit upserts → completions →
   habit deletes → preferences. Each request carries the outbox id as an
   `Idempotency-Key` header, so a retried request is never applied twice.
2. **Pull** changes since the last cursor (`updatedSince`) for habits and completions.

## Duplicate prevention

- Completion ids are deterministic: `<habitId>:<YYYY-MM-DD>`. A habit can only
  have one completion per local day, on the device and on the server.
- Idempotency keys on every mutating request.
- Single-flight sync and single-flight token refresh.

## Failure handling

- **Network error, timeout, 408, 429, 5xx**: the entry stays queued with
  exponential backoff (5 s, 10 s, 20 s … max 15 min). Pushing stops for this
  cycle on a network error.
- **Other 4xx**: the entry stays queued with its error; sync status shows an error.
  Local data is never deleted because the server rejected it.
- **401**: the interceptor refreshes the token once and retries. The user is
  signed out only if the server rejects the refresh token itself; being offline never signs anyone out.

## Conflict-resolution rules

| Situation | Rule |
|---|---|
| Pulled server change for a record with **unsynced local changes** | Local wins. The local change is pushed; the server decides on push. |
| Pulled server change for a **synced** record | Server wins; local copy replaced. |
| Push of a habit edit gets **409 Conflict** (server has a newer version) | Server copy is applied locally. The local edit is kept in `conflicts` and shown to the user, who can keep the server version or re-apply theirs (re-based on the server version). |
| Completion pushed for the same habit and day from two devices | Same id on both, so the server keeps one record; the later write's quantity wins. |
| Completion undone on one device, re-completed on another | Last write by `updatedAt` wins on the server. |
| Server deleted a habit that has **no** local changes | Habit and its completions are removed locally. |
| Server deleted a habit that **has** local changes | The local change is pushed; the server's response (404 or 409) decides, and the user sees the result. |
| User edits a habit again while its previous push is in flight | The server version number is adopted but the newer local edit stays pending and is pushed next. |

## Sync status shown to the user

`local-only` (development mode), `offline` (with pending count), `syncing`,
`synced` (with time), `error` (with pending count and message). Conflicts are listed separately.
