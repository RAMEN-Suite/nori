import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  type InputSignal,
  type Signal,
  signal,
  type WritableSignal,
  untracked,
} from '@angular/core';

import { TranslocoPipe } from '@jsverse/transloco';
import { LucideX } from '@lucide/angular';
import { Button } from '@sushi-kit/angular';

import { FeedbackOverlayDirective } from '../../../../directives/feedback-overlay.directive';
import { FeedbackComponent } from '../../shared/feedback/feedback.component';
import { NotificationService, type StatusNotification } from '../../../../services/interaction/notification.service';
import { ApplicationState } from '../../../../states/application.state';
import { notificationMessageParts, type NotificationMessagePart } from '../../../../utils/notification-message';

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
  protected readonly isVisible: Signal<boolean> = computed((): boolean => this.visible() || !!this.notifications.current()?.link);
  protected readonly messageParts: Signal<readonly NotificationMessagePart[]> = computed(
    (): readonly NotificationMessagePart[] => {
      const notification: StatusNotification | null = this.notifications.current();

      return notification
        ? notificationMessageParts(notification.message, notification.emphasis ?? [], notification.link?.label)
        : [];
    },
  );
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

  protected openLink(event: MouseEvent, notification: StatusNotification): void {
    event.preventDefault();
    void this.notifications.followLink(notification);
  }
}
