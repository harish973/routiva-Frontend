# Routiva — mobile app (Android & iOS)

Routiva is a gamified, offline-first habit tracker. This repository is the
mobile frontend only: Angular + Ionic + Capacitor. The web app and the
NestJS backend live elsewhere.

> **Status:** foundation phase. The architecture, data layer, offline sync,
> authentication, business rules, design tokens and tab navigation shell are
> built and tested. Feature screens are being built next from the Figma
> frames; see [docs/SCREEN-INVENTORY.md](docs/SCREEN-INVENTORY.md).

## Stack

| Concern | Choice |
|---|---|
| Framework | Angular 22 (standalone components, signals, strict TypeScript) |
| Mobile UI | Ionic Angular 9 (custom-styled; no default Ionic look) |
| Native | Capacitor 9: App, Network, Preferences, Local Notifications, Status Bar, Haptics |
| Local data | IndexedDB via `idb` |
| Charts | Apache ECharts |
| Tests | Vitest (Angular unit-test builder), `fake-indexeddb` |
| Lint | ESLint with angular-eslint (TypeScript + template accessibility rules) |
| Font | Inter, bundled locally (`@fontsource-variable/inter`) so it works offline |

## Getting started

```bash
npm install
npm start            # dev server, development data adapter (no backend needed)
npm run test:ci      # unit tests
npm run lint
npm run build        # production web build into www/
```

### Environments

| File | Used by | Backend |
|---|---|---|
| `src/environments/environment.development.ts` | `npm start`, `npm run build:dev` | `development` adapter: accounts and data stay on the device; UI shows a **Development mode** badge |
| `src/environments/environment.ts` | `npm run build` | `remote`: set `apiBaseUrl` (including `/api/v1`) before releasing |

A production build with no `apiBaseUrl` shows a configuration error instead of
falling back to development data. A production build can never use the development adapter.

### Native builds

The Capacitor 9 CLI needs **Node 24 or newer**.

```bash
npm run cap:sync     # build web assets and copy them into android/ and ios/
npm run cap:android  # open in Android Studio (needs the Android SDK)
npm run cap:ios      # open in Xcode (macOS only)
```

## Architecture

```
src/app/
  core/
    authentication/   AuthService, session storage, remote + development auth backends
    configuration/    environment typing and validation
    domain/           pure business rules: schedules, streaks, XP, achievements, analytics
    guards/           auth, guest and onboarding route guards
    interceptors/     bearer token + one-shot refresh on 401
    services/         app-wide services: progress (read facade), gamification,
                      theme, preferences, notifications, connectivity, onboarding,
                      session bootstrap
    utils/            local-calendar-day (DateKey) helpers
  data-access/
    api/              ApiClient (single HTTP entry point), typed endpoint services, DTOs
    local-storage/    LocalDatabaseService: the only code that touches IndexedDB
    repositories/     HabitRepository, CompletionRepository: local-first writes + outbox
    synchronization/  outbox helpers, SyncService (push/pull, retries, conflicts)
  design-system/
    tokens/           CSS custom properties + SCSS mixins (glass, pressable, focus ring)
    themes/           Ionic variable mapping
    animations/       shared keyframes (respect prefers-reduced-motion)
    icons/            registers only the Ionicons the app uses
  layouts/
    main-layout/      ion-tabs shell + floating glass tab bar
  shared/components/  reusable UI (achievement celebration, …)
  features/           one folder per feature screen set (being built)
  models/             shared TypeScript interfaces
```

Rules the code follows:

- Every component has separate `.ts`, `.html`, `.scss` and `.spec.ts` files.
- Components hold view state only. Business rules live in `core/domain` (pure,
  unit-tested functions); persistence lives in `data-access`.
- No component touches IndexedDB or HttpClient directly.
- Colours, spacing, radii, shadows, blur and durations come from design tokens only.

More detail:

- [Offline storage, sync and conflict rules](docs/OFFLINE-SYNC.md)
- [Backend API contract](docs/API-CONTRACT.md)
- [XP, levels, streaks and achievements](docs/GAMIFICATION.md)
- [Screen inventory and route map](docs/SCREEN-INVENTORY.md)

## Known limitations (current phase)

- **Figma not yet verified.** Design tokens are provisional until checked against the Figma file.
- **Screens not built yet**, so `app.routes.ts` is still empty.
- **Token storage:** the session (including the refresh token) is kept in
  Capacitor Preferences, which is private to the app but not hardware-encrypted.
  Planned: move the refresh token to iOS Keychain / Android Keystore with a vetted secure-storage plugin.
- **Payments:** the premium screen will show plans but cannot take payment until a real
  provider (App Store / Google Play billing) is connected. No purchase is ever simulated.
- **Native builds** have not been compiled in CI yet (see the build log in the latest delivery notes).
- **API paths** marked "proposed" in the API contract need confirming with the backend team.
