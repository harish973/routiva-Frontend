import { Injectable, signal } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { LocalNotifications, ScheduleOn } from '@capacitor/local-notifications';
import { Habit } from '../../models/habit/habit.model';
import { NotificationPermission } from '../../models/reminder/reminder.model';

/** Android channel id; created once on Android 8+. */
const REMINDER_CHANNEL = 'habit-reminders';

/**
 * Schedules on-device habit reminders with Capacitor Local Notifications.
 *
 * Reminders repeat weekly on each scheduled weekday (or daily), which both
 * Android and iOS support natively, so they keep firing while the app is
 * closed. Monthly and interval habits get a daily reminder because neither
 * platform can repeat on those patterns; the app hides the habit on days it
 * is not due.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  private readonly permissionSignal = signal<NotificationPermission>('prompt');
  readonly permission = this.permissionSignal.asReadonly();
  readonly isNative = Capacitor.isNativePlatform();

  async refreshPermission(): Promise<NotificationPermission> {
    if (!this.isNative) {
      this.permissionSignal.set('unsupported');
      return 'unsupported';
    }
    const status = await LocalNotifications.checkPermissions();
    const permission = toPermission(status.display);
    this.permissionSignal.set(permission);
    return permission;
  }

  /** Asks the OS for permission. Once denied, the user has to enable it in system settings. */
  async requestPermission(): Promise<NotificationPermission> {
    if (!this.isNative) {
      this.permissionSignal.set('unsupported');
      return 'unsupported';
    }
    const status = await LocalNotifications.requestPermissions();
    const permission = toPermission(status.display);
    this.permissionSignal.set(permission);
    if (permission === 'granted' && Capacitor.getPlatform() === 'android') {
      await LocalNotifications.createChannel({
        id: REMINDER_CHANNEL,
        name: 'Habit reminders',
        description: 'Reminders for the habits you schedule',
        importance: 4,
      });
    }
    return permission;
  }

  /** Replaces every scheduled reminder with the current habit settings. */
  async syncReminders(habits: readonly Habit[], enabled: boolean): Promise<void> {
    if (!this.isNative || (await this.refreshPermission()) !== 'granted') {
      return;
    }
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({ notifications: pending.notifications.map(({ id }) => ({ id })) });
    }
    if (!enabled) {
      return;
    }

    const notifications = habits
      .filter((habit) => habit.reminderEnabled && !habit.archived && habit.schedule.reminderTime !== undefined)
      .flatMap((habit) =>
        reminderSlots(habit).map((on, index) => ({
          id: notificationId(habit.id, index),
          title: habit.name,
          body: habit.description ?? `Time for ${habit.name}. Keep your streak going.`,
          channelId: REMINDER_CHANNEL,
          schedule: { on, allowWhileIdle: true },
          extra: { habitId: habit.id },
        })),
      );
    if (notifications.length > 0) {
      await LocalNotifications.schedule({ notifications });
    }
  }
}

function reminderSlots(habit: Habit): ScheduleOn[] {
  const [hour, minute] = (habit.schedule.reminderTime ?? '09:00').split(':').map(Number);
  const frequency = habit.schedule.frequency;
  if (frequency.kind === 'weekdays') {
    // Capacitor weekdays are 1 = Sunday … 7 = Saturday.
    return frequency.days.map((day) => ({ weekday: day + 1, hour, minute }));
  }
  return [{ hour, minute }];
}

/** Stable 31-bit notification id per habit and slot, so rescheduling replaces rather than duplicates. */
export function notificationId(habitId: string, slot: number): number {
  let hash = 0;
  for (const char of `${habitId}:${slot}`) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return Math.abs(hash) % 2_147_483_647;
}

function toPermission(state: string): NotificationPermission {
  if (state === 'granted') {
    return 'granted';
  }
  if (state === 'denied') {
    return 'denied';
  }
  return 'prompt';
}
