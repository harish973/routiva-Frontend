# Screen inventory and route mapping

**Status: not yet verified against Figma.** The Figma connector hit its plan
limit during Phase 1, so the file could not be inspected. This list comes from
the agreed requirements and will be checked against the exported Figma frames
before each screen is built. Screens that turn out not to exist in Figma are
flagged rather than invented.

| # | Screen | Route | Component | In Figma? | Built |
|---|---|---|---|---|---|
| 1 | Welcome | `/welcome` | `features/welcome/welcome.page` | ? | – |
| 2 | Product introduction | `/welcome/intro` | `features/welcome/intro.page` | ? | – |
| 3 | Sign in | `/auth/sign-in` | `features/authentication/sign-in.page` | ? | – |
| 4 | Create account | `/auth/create-account` | `features/authentication/create-account.page` | ? | – |
| 5 | Forgot password | `/auth/forgot-password` | `features/authentication/forgot-password.page` | ? | – |
| 6 | Reset password | `/auth/reset-password` | `features/authentication/reset-password.page` | ? | – |
| 7 | Onboarding: goals | `/onboarding/goals` | `features/onboarding/goals.step` | ? | – |
| 8 | Onboarding: habit preferences | `/onboarding/habits` | `features/onboarding/habit-preferences.step` | ? | – |
| 9 | Onboarding: routine | `/onboarding/routine` | `features/onboarding/routine.step` | ? | – |
| 10 | Onboarding: reminders | `/onboarding/reminders` | `features/onboarding/reminders.step` | ? | – |
| 11 | Onboarding complete | `/onboarding/done` | `features/onboarding/complete.step` | ? | – |
| 12 | Home dashboard (light/dark) | `/tabs/home` | `features/dashboard/dashboard.page` | ? | – |
| 13 | Habit list | `/tabs/habits` | `features/habits/habit-list.page` | ? | – |
| 14 | Create habit | `/habits/new` | `features/habits/habit-form.page` | ? | – |
| 15 | Edit habit | `/habits/:id/edit` | `features/habits/habit-form.page` | ? | – |
| 16 | Habit details and history | `/habits/:id` | `features/habits/habit-detail.page` | ? | – |
| 17 | Schedule and frequency | sheet inside habit form | `features/habits/schedule-editor.component` | ? | – |
| 18 | Template library | `/templates` | `features/habit-templates/template-library.page` | ? | – |
| 19 | Calendar | `/tabs/calendar` | `features/calendar/calendar.page` | ? | – |
| 20 | Insights | `/tabs/insights` | `features/insights/insights.page` | ? | – |
| 21 | Achievements and rewards | `/achievements` | `features/achievements/achievements.page` | ? | – |
| 22 | Challenges | `/challenges` | `features/challenges/challenges.page` | ? | – |
| 23 | Reminder centre | `/reminders` | `features/reminders/reminder-center.page` | ? | – |
| 24 | Profile and account | `/tabs/profile` | `features/profile/profile.page` | ? | – |
| 25 | Edit profile | `/profile/edit` | `features/profile/edit-profile.page` | ? | – |
| 26 | Appearance | `/settings/appearance` | `features/settings/appearance.page` | ? | – |
| 27 | Privacy and data | `/privacy` | `features/privacy/privacy.page` | ? | – |
| 28 | Premium | `/premium` | `features/premium/premium.page` | ? | – |
| – | Floating glass tab bar | (all `/tabs/*`) | `layouts/main-layout/floating-tab-bar` | ? | ✓ (pending visual check) |
| – | Achievement celebration | overlay | `shared/components/achievement-celebration` | ? | ✓ (pending visual check) |

## Design tokens to confirm against Figma

Colours, radii, blur levels, shadows and motion durations in
`src/app/design-system/tokens/_tokens.scss` are provisional (emerald accent,
Inter, glassmorphism, per the brief) until checked against Figma variables.
