import { Component, effect, inject, viewChild, ElementRef } from '@angular/core';
import { IonIcon } from '@ionic/angular';
import { GamificationService } from '../../../core/services/gamification.service';

const BURST_PARTICLES = Array.from({ length: 12 }, (_, index) => {
  const angle = (index / 12) * Math.PI * 2;
  return { x: `${Math.cos(angle) * 110}px`, y: `${Math.sin(angle) * 110}px`, delay: `${(index % 3) * 40}ms` };
});

/** Full-screen celebration shown once for each newly unlocked achievement. */
@Component({
  selector: 'app-achievement-celebration',
  imports: [IonIcon],
  templateUrl: './achievement-celebration.component.html',
  styleUrl: './achievement-celebration.component.scss',
})
export class AchievementCelebrationComponent {
  protected readonly gamification = inject(GamificationService);
  protected readonly particles = BURST_PARTICLES;
  private readonly dismissButton = viewChild<ElementRef<HTMLButtonElement>>('dismissButton');

  constructor() {
    // Move focus into the dialog so screen-reader and keyboard users land on it.
    effect(() => {
      if (this.gamification.pendingCelebration() !== null) {
        queueMicrotask(() => this.dismissButton()?.nativeElement.focus());
      }
    });
  }

  protected dismiss(): void {
    this.gamification.dismissCelebration();
  }
}
