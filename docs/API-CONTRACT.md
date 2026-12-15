# Backend API contract (frontend expectations)

Base URL: `environment.apiBaseUrl`, which includes the `/api/v1` prefix.
All bodies are JSON. Authenticated requests send `Authorization: Bearer <accessToken>`.
Mutating requests from the sync engine send `Idempotency-Key: <uuid>`; the
server should return the original result when it sees a key again.

Error bodies should include `{ "message": string }`.

> The endpoint names come from the agreed module list. Paths, query
> parameters and the 409 body marked **(proposed)** are what the frontend is
> built against and need confirming with the NestJS team.

## Authentication

| Method | Path | Body | Response |
|---|---|---|---|
| POST | `auth/register` | `{ email, password, displayName, timeZone }` | `{ user, tokens }` |
| POST | `auth/login` | `{ email, password }` | `{ user, tokens }` · 401 on bad credentials |
| POST | `auth/refresh` | `{ refreshToken }` | `{ user, tokens }` · 401 if revoked/expired |
| POST | `auth/logout` | `{ refreshToken }` | 204 |
| POST | `auth/forgot-password` | `{ email }` | 204 (always, to avoid account enumeration) |
| POST | `auth/reset-password` | `{ token, password }` | 204 |
| GET | `auth/me` | — | `User` |
| PATCH | `auth/me` **(proposed)** | `{ displayName?, timeZone?, avatarUrl? }` | `User` |
| DELETE | `auth/me` **(proposed)** | — | 204 |

`tokens = { accessToken, refreshToken, accessTokenExpiresAt (ISO) }`.

## Habits

| Method | Path | Notes |
|---|---|---|
| GET | `habits?updatedSince=<cursor>` **(proposed)** | `{ items: Habit[], cursor }`; includes tombstones (`deletedAt`) |
| GET | `habits/:id` | `Habit` |
| PUT | `habits/:id` **(proposed: create-or-update)** | Body is the habit plus `baseVersion`. 200 with the saved habit (new `version`). **409** `{ current: Habit }` when `baseVersion` is older than the server's. |
| DELETE | `habits/:id` | 204; 404 is treated as already deleted |
| POST | `habits/:id/complete` | `{ date: YYYY-MM-DD, quantity, timeZone, completedAt }` → `Completion`. Upsert by `(habitId, date)`. |
| DELETE | `habits/:id/completions/:date` | Undo. 204; 404 treated as already undone |

Client-generated UUIDs are used as habit ids so habits can be created offline.

## Calendar

| Method | Path | Notes |
|---|---|---|
| GET | `calendar/history?updatedSince=<cursor>` **(proposed)** | `{ items: Completion[], cursor }`, including tombstones |
| GET | `calendar/day/:date` | Daily details (not needed by the app; computed locally) |

## Dashboard, analytics, gamification

The app computes these locally from habits and completions so they work
offline (see `core/domain`). The server endpoints (`dashboard/*`,
`analytics/*`, `gamification/*`) can be used for cross-device checks, but the
frontend does not depend on them. The XP rules in `docs/GAMIFICATION.md`
must be mirrored on the server if the server also reports XP.

## Settings

| Method | Path | Notes |
|---|---|---|
| GET | `settings/preferences` | `UserPreferences` |
| PUT | `settings/preferences` | `UserPreferences` → saved copy |

## Models

See `src/app/models/**` for the exact TypeScript shapes. Dates that mean a
calendar day are `YYYY-MM-DD` strings in the user's local timezone; instants
are ISO 8601 timestamps.
