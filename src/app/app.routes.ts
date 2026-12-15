import { Routes } from '@angular/router';

/**
 * Route map. Feature screens are added here, lazy-loaded, as they are built
 * from the Figma frames; docs/SCREEN-INVENTORY.md lists every planned route.
 *
 * Planned structure:
 *   /welcome, /auth/*           guest-only (guestGuard)
 *   /onboarding/*               signed in, onboarding not finished
 *   /tabs/{home|habits|calendar|insights|profile}
 *                               MainLayoutComponent with the floating tab bar
 *   /habits/new, /habits/:id, /habits/:id/edit, /templates, /achievements,
 *   /challenges, /reminders, /settings/appearance, /privacy, /premium
 *                               full-screen pages pushed over the tabs
 */
export const routes: Routes = [];
