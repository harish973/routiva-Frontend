import { Injectable, OnDestroy, signal } from '@angular/core';
import { PluginListenerHandle } from '@capacitor/core';
import { Network } from '@capacitor/network';

/** Tracks whether the device currently has a network connection. */
@Injectable({ providedIn: 'root' })
export class ConnectivityService implements OnDestroy {
  private readonly onlineSignal = signal(typeof navigator === 'undefined' ? true : navigator.onLine);
  private listener: PluginListenerHandle | null = null;

  readonly online = this.onlineSignal.asReadonly();

  async start(): Promise<void> {
    if (this.listener !== null) {
      return;
    }
    try {
      const status = await Network.getStatus();
      this.onlineSignal.set(status.connected);
      this.listener = await Network.addListener('networkStatusChange', (change) => {
        this.onlineSignal.set(change.connected);
      });
    } catch {
      // Network plugin unavailable (e.g. unit tests); keep the navigator.onLine value.
    }
  }

  ngOnDestroy(): void {
    void this.listener?.remove();
    this.listener = null;
  }
}
