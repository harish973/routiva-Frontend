/**
 * Reminders belong to habits: a habit's reminder time lives in its schedule
 * and is synchronised with the habit. The reminder centre edits those fields.
 */
export type NotificationPermission = 'granted' | 'denied' | 'prompt' | 'unsupported';

export interface HabitReminderView {
  readonly habitId: string;
  readonly habitName: string;
  readonly icon: string;
  readonly time: string;
  readonly enabled: boolean;
  readonly frequencyLabel: string;
}
