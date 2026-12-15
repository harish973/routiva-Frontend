export interface User {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly avatarUrl?: string;
  readonly timeZone: string;
  readonly createdAt: string;
  readonly premium: boolean;
}

export interface AuthTokens {
  readonly accessToken: string;
  readonly refreshToken: string;
  /** ISO timestamp when the access token expires. */
  readonly accessTokenExpiresAt: string;
}

export interface AuthSession {
  readonly user: User;
  readonly tokens: AuthTokens;
}

export interface SignInRequest {
  readonly email: string;
  readonly password: string;
}

export interface RegisterRequest {
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
  readonly timeZone: string;
}

export interface ResetPasswordRequest {
  readonly token: string;
  readonly password: string;
}

export type ThemePreference = 'light' | 'dark' | 'system';

export interface NotificationPreferences {
  readonly enabled: boolean;
  readonly dailySummaryTime?: string;
  readonly streakWarnings: boolean;
  readonly achievementAlerts: boolean;
}

export interface UserPreferences {
  readonly theme: ThemePreference;
  readonly notifications: NotificationPreferences;
  readonly weekStartsOn: 'monday' | 'sunday';
  readonly updatedAt: string;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  theme: 'system',
  notifications: {
    enabled: true,
    streakWarnings: true,
    achievementAlerts: true,
  },
  weekStartsOn: 'monday',
  updatedAt: new Date(0).toISOString(),
};

export interface OnboardingState {
  readonly step: number;
  readonly goals: readonly string[];
  readonly preferredCategories: readonly string[];
  readonly routine: 'morning' | 'afternoon' | 'evening' | 'flexible' | null;
  readonly reminderTime: string | null;
  readonly completed: boolean;
}

export const INITIAL_ONBOARDING: OnboardingState = {
  step: 0,
  goals: [],
  preferredCategories: [],
  routine: null,
  reminderTime: null,
  completed: false,
};
