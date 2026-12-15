import { Component } from '@angular/core';
import { IonTabs } from '@ionic/angular';
import { FloatingTabBarComponent } from './floating-tab-bar/floating-tab-bar.component';

/**
 * Shell for the five primary tabs. `ion-tabs` keeps a separate navigation
 * stack per tab, so returning to a tab restores where the user left it.
 */
@Component({
  selector: 'app-main-layout',
  imports: [IonTabs, FloatingTabBarComponent],
  templateUrl: './main-layout.component.html',
  styleUrl: './main-layout.component.scss',
})
export class MainLayoutComponent {}
