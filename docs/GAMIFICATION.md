# Gamification rules

All rules are deterministic and implemented as pure functions in
`src/app/core/domain/` (`xp.rules.ts`, `achievement.rules.ts`, `streak.rules.ts`)
with unit tests alongside.

## XP

| Event | XP | Ledger id (prevents duplicates) |
|---|---|---|
| Habit completed for a day | 10 | `completion:<habitId>:<date>` |
| Perfect day (≥1 habit due, all due habits done) | 25 | `perfect-day:<date>` |
| A streak reaches 7 / 30 / 100 occurrences | 50 / 150 / 500 | `streak:<habitId>:<length>:<runStart>` |
| Achievement unlocked | achievement's reward | `achievement:<id>` |
| Challenge completed | challenge's reward | once per challenge id |

XP is **recomputed from stored completions** instead of being added up as
events happen. The same event always produces the same ledger id, so nothing
can be counted twice, and undoing a completion removes the XP it gave.
Completions dated in the future or before a habit's start date earn nothing.

Achievements and completed challenges are permanent: their reward stays even
if the completions behind them are later undone.

## Levels

Total XP needed for level *n* is `50 × n × (n − 1)`: level 2 at 100, level 3
at 300, level 4 at 600, level 5 at 1,000. Each level needs 100 XP more than the last.

## Streaks

- **Fixed-day habits** (daily, chosen weekdays, monthly days, every N days):
  consecutive scheduled days completed. Unscheduled days are skipped.
- **N times a week**: consecutive Monday-to-Sunday weeks in which the target was met.
- Today not being done yet never breaks a streak.
- **Overall streak**: consecutive perfect days; days with nothing due are skipped.

## Weekly-count habits and completion rates

A habit done "3× a week" has no fixed days. For daily rates it counts as due
on each day it was done, as due today while the week's target is unmet, and
any shortfall counts as missed on the last day of a finished week. A user who
does it on Monday, Wednesday and Friday therefore has no "missed" days.

## Achievements and challenges

Defined in `achievement.rules.ts` (`ACHIEVEMENTS`, `CHALLENGES`). Each
achievement unlocks once; the unlock is stored with its timestamp and is never
awarded again.
