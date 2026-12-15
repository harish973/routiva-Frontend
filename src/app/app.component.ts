import { Component, inject } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { APP_ENVIRONMENT, configurationProblem } from './core/configuration/app-environment';
import { AuthService } from './core/authentication/auth.service';
import { AchievementCelebrationComponent } from './shared/components/achievement-celebration/achievement-celebration.component';

@Component({
  selector: 'app-root',
  imports: [IonApp, IonRouterOutlet, AchievementCelebrationComponent],
  templateUrl: './app.component.html',
  styleUrl: './app.component.scss',
})
export class AppComponent {
  private readonly environment = inject(APP_ENVIRONMENT);
  protected readonly auth = inject(AuthService);
  protected readonly configurationError = configurationProblem(this.environment);
  protected readonly developmentMode = this.environment.backendMode === 'development';
}
