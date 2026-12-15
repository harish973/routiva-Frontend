import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AuthService } from '../authentication/auth.service';
import { OnboardingService } from '../services/onboarding.service';

/** Only signed-in users may enter the main app. */
export const authGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? true : inject(Router).createUrlTree(['/welcome']);
};

/** Signed-in users skip the welcome and sign-in screens. */
export const guestGuard: CanMatchFn = () => {
  const auth = inject(AuthService);
  return auth.isAuthenticated() ? inject(Router).createUrlTree(['/tabs/home']) : true;
};

/** Sends users who have not finished onboarding back to it. */
export const onboardingCompleteGuard: CanMatchFn = async () => {
  const onboarding = inject(OnboardingService);
  await onboarding.ensureLoaded();
  return onboarding.state().completed ? true : inject(Router).createUrlTree(['/onboarding']);
};
