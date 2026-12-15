import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { IonIcon } from '@ionic/angular';
import { filter, map } from 'rxjs';

export interface TabDefinition {
  readonly path: string;
  readonly label: string;
  readonly icon: string;
  readonly activeIcon: string;
}

export const PRIMARY_TABS: readonly TabDefinition[] = [
  { path: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { path: 'habits', label: 'Habits', icon: 'checkmark-circle-outline', activeIcon: 'checkmark-circle' },
  { path: 'calendar', label: 'Calendar', icon: 'calendar-outline', activeIcon: 'calendar' },
  { path: 'insights', label: 'Insights', icon: 'stats-chart-outline', activeIcon: 'stats-chart' },
  { path: 'profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

/**
 * Routiva's floating glass tab bar. Each tab is a real router link, so it is
 * focusable, announces itself as a link, and works with the keyboard.
 */
@Component({
  selector: 'app-floating-tab-bar',
  imports: [RouterLink, IonIcon],
  templateUrl: './floating-tab-bar.component.html',
  styleUrl: './floating-tab-bar.component.scss',
})
export class FloatingTabBarComponent {
  private readonly router = inject(Router);

  protected readonly tabs = PRIMARY_TABS;

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );

  protected readonly activeIndex = computed(() => {
    const segment = this.url().split('?')[0].split('/')[2] ?? '';
    const index = this.tabs.findIndex((tab) => tab.path === segment);
    return index === -1 ? 0 : index;
  });
}
