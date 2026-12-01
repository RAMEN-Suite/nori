import { inject, Injectable, signal, type Signal, type WritableSignal } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';

import { InteractionBlockedError } from '../../models/interaction-blocked-error';

export type InteractionState = { readonly phase: 'ready' } | { readonly phase: 'executing'; readonly projectId: string };

/** Prevents concurrent writes while a model change is actually being saved. */
@Injectable({ providedIn: 'root' })
export class InteractionStateService {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly state: WritableSignal<InteractionState> = signal({ phase: 'ready' });
  public readonly current: Signal<InteractionState> = this.state.asReadonly();

  public assertCanMutate(): void {
    if (this.current().phase !== 'ready') {
      throw new InteractionBlockedError(this.translations.translate('editor.operationInProgress'));
    }
  }

  public async mutate<T>(projectId: string, operation: () => Promise<T>): Promise<T> {
    this.assertCanMutate();
    this.state.set({ phase: 'executing', projectId });

    try {
      return await operation();
    } finally {
      this.state.set({ phase: 'ready' });
    }
  }
}
