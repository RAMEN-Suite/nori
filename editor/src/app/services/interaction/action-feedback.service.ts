import { computed, inject, Injectable, signal, type Signal, type WritableSignal } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import { type LucideIconData } from '@lucide/angular';

import { type ActionFeedbackOwner, type FeedbackSeverity } from '../../models/feedback';
import { errorMessage } from '../../utils/error-message';
import { NotificationService } from './notification.service';

export interface ActionFeedbackOptions {
  readonly owner: ActionFeedbackOwner;
  readonly title: string;
  readonly description: string;
  readonly severity: FeedbackSeverity;
  readonly icon?: LucideIconData;
  readonly label: string;
  readonly buttonIcon?: LucideIconData;
  readonly run: () => void | Promise<void>;
  readonly cancel: () => void;
}

export interface ActionFeedback extends ActionFeedbackOptions {
  readonly id: string;
}

/** One persistent bottom slot. Owners explicitly release actions; no action has a timer. */
@Injectable({ providedIn: 'root' })
export class ActionFeedbackService {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly notifications: NotificationService = inject(NotificationService);
  private readonly entries: WritableSignal<ReadonlyMap<string, ActionFeedback>> = signal(new Map());
  private readonly running: WritableSignal<string | null> = signal(null);
  private sequence: number = 0;
  public readonly current: Signal<ActionFeedback | null> = computed((): ActionFeedback | null => {
    const actions: readonly ActionFeedback[] = [...this.entries().values()];

    return actions[0] ?? null;
  });
  public readonly isPending: Signal<boolean> = computed((): boolean => this.running() !== null);

  public publish(options: ActionFeedbackOptions): string {
    const id: string = this.entries().get(options.owner)?.id ?? `nori-action-${++this.sequence}`;

    this.entries.update((entries: ReadonlyMap<string, ActionFeedback>): ReadonlyMap<string, ActionFeedback> =>
      new Map(entries).set(options.owner, { ...options, id }),
    );

    return id;
  }

  public release(id: string): void {
    this.entries.update(
      (entries: ReadonlyMap<string, ActionFeedback>): ReadonlyMap<string, ActionFeedback> =>
        new Map([...entries].filter(([, action]: [string, ActionFeedback]): boolean => action.id !== id)),
    );
  }

  public cancelCurrent(): boolean {
    const action: ActionFeedback | null = this.current();

    if (!action || this.isPending()) return false;

    this.cancel(action);

    return true;
  }

  public cancel(action: ActionFeedback): void {
    if (this.current() !== action || this.isPending()) return;

    action.cancel();
    this.release(action.id);
  }

  public async run(action: ActionFeedback): Promise<void> {
    if (this.current() !== action || this.isPending()) return;

    this.running.set(action.id);

    try {
      await action.run();
    } catch (error: unknown) {
      this.notifications.show({ status: 'error', message: errorMessage(error, this.translations) });
    } finally {
      this.running.set(null);
    }
  }
}
