import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  type InputSignal,
  signal,
  type WritableSignal,
  untracked,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { LucideX } from '@lucide/angular';
import { Button } from '@sushi-kit/angular';
import { FeedbackOverlayDirective } from '../../../../directives/feedback-overlay.directive';
import { FeedbackComponent } from '../../shared/feedback/feedback.component';
import { NotificationService } from '../../../../services/interaction/notification.service';
import { ApplicationState } from '../../../../states/application.state';

/** Outlet for transient status notifications. */
@Component({
  selector: 'nori-notifications',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { style: 'display: contents' },
  imports: [FeedbackOverlayDirective, FeedbackComponent, Button, TranslocoPipe, LucideX],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.scss',
})
export class NotificationsComponent {
  public readonly visible: InputSignal<boolean> = input(true);
  protected readonly appearance: ApplicationState = inject(ApplicationState);
  protected readonly notifications: NotificationService = inject(NotificationService);
  private readonly interactions: WritableSignal<Readonly<Record<'hover' | 'focus', boolean>>> = signal({
    hover: false,
    focus: false,
  });

  public constructor() {
    effect((): void => {
      if (!this.notifications.current()) {
        untracked((): void => {
          this.setInteraction('hover', false);
          this.setInteraction('focus', false);
        });
      }
    });
    inject(DestroyRef).onDestroy((): void => {
      this.setInteraction('hover', false);
      this.setInteraction('focus', false);
    });
  }

  protected setInteraction(kind: 'hover' | 'focus', active: boolean): void {
    if (this.interactions()[kind] === active) return;
    this.interactions.update(
      (current: Readonly<Record<'hover' | 'focus', boolean>>): Readonly<Record<'hover' | 'focus', boolean>> => ({
        ...current,
        [kind]: active,
      }),
    );
    if (active) this.notifications.pause();
    else this.notifications.resume();
  }

  protected handleFocusOut(event: FocusEvent): void {
    const container: EventTarget | null = event.currentTarget;
    if (container instanceof HTMLElement && event.relatedTarget instanceof Node && container.contains(event.relatedTarget))
      return;
    this.setInteraction('focus', false);
  }
}
