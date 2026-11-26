import { computed, inject, Injectable, signal, type Signal, type WritableSignal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { InteractionBlockedError } from '../../models/InteractionBlockedError';
import { type BlockingActionOwner } from '../../models/Feedback';

export interface InteractionHandle {
  readonly id: string;
  readonly signal: AbortSignal;
}

export type MutationKind = 'workspace-edit' | 'property-edit';

export interface ActiveInteraction extends InteractionHandle {
  readonly phase: 'decision' | 'executing';
  readonly owner: BlockingActionOwner | 'workspace-edit';
  readonly projectId: string;
  readonly revision?: string;
  readonly allowedMutation?: 'property-edit';
}

export type InteractionState = { readonly phase: 'ready' } | ActiveInteraction;
export interface InteractionAttention {
  readonly interactionId: string;
  readonly sequence: number;
}

/** Authoritative command gate. Presentation reacts to this state; it never grants editing permission. */
@Injectable({ providedIn: 'root' })
export class InteractionStateService {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly state: WritableSignal<InteractionState> = signal({ phase: 'ready' });
  private readonly attentionState: WritableSignal<InteractionAttention | null> = signal(null);
  private controller: AbortController | null = null;
  private sequence: number = 0;
  public readonly current: Signal<InteractionState> = this.state.asReadonly();
  public readonly attention: Signal<InteractionAttention | null> = this.attentionState.asReadonly();

  public readonly blockedMessageKey: Signal<string> = computed((): string => {
    const state: InteractionState = this.current();
    return state.phase === 'executing'
      ? 'editor.operationInProgress'
      : state.phase === 'decision' && state.allowedMutation === 'property-edit'
        ? 'editor.resolvePendingPropertyAction'
        : 'editor.resolvePendingAction';
  });

  public beginDecision(
    owner: BlockingActionOwner,
    projectId: string,
    revision: string,
    allowedMutation?: 'property-edit',
  ): InteractionHandle {
    this.assertCanMutate();
    return this.begin({ phase: 'decision', owner, projectId, revision, allowedMutation });
  }

  public assertCanMutate(kind: MutationKind = 'workspace-edit'): void {
    const state: InteractionState = this.current();
    if (state.phase === 'ready' || (state.phase === 'decision' && state.allowedMutation === kind)) return;
    this.attentionState.update((attention): InteractionAttention => ({
      interactionId: state.id,
      sequence: (attention?.sequence ?? 0) + 1,
    }));
    throw new InteractionBlockedError(this.translations.translate(this.blockedMessageKey()), state.owner !== 'workspace-edit');
  }

  public async mutate<T>(projectId: string, operation: () => Promise<T>, kind: MutationKind = 'workspace-edit'): Promise<T> {
    this.assertCanMutate(kind);
    const previous: InteractionState = this.current();
    if (previous.phase === 'decision') {
      if (previous.projectId !== projectId) this.assertCanMutate();
      return this.editProperties(previous, operation);
    }
    const handle: InteractionHandle = this.begin({ phase: 'executing', owner: 'workspace-edit', projectId });
    try {
      return await operation();
    } finally {
      this.end(handle);
    }
  }

  private async editProperties<T>(decision: ActiveInteraction, operation: () => Promise<T>): Promise<T> {
    this.attentionState.set(null);
    this.state.set({ ...decision, phase: 'executing' });
    try {
      return await operation();
    } finally {
      if (this.owns(decision)) this.state.set(decision);
    }
  }

  public async executeDecision(handle: InteractionHandle, operation: () => Promise<void>): Promise<boolean> {
    const state: InteractionState = this.current();
    if (state.phase !== 'decision' || !this.owns(handle)) return false;
    this.attentionState.set(null);
    this.state.set({ ...state, phase: 'executing' });
    try {
      await operation();
      if (!this.owns(handle)) return false;
      this.end(handle);
      return true;
    } catch (error: unknown) {
      if (this.owns(handle)) this.state.set(state);
      throw error;
    }
  }

  public end(handle: InteractionHandle): void {
    const state: InteractionState = this.current();
    if (state.phase === 'ready' || state.id !== handle.id) return;
    this.controller?.abort();
    this.controller = null;
    this.attentionState.set(null);
    this.state.set({ phase: 'ready' });
  }

  private begin(options: Omit<ActiveInteraction, keyof InteractionHandle>): InteractionHandle {
    this.controller = new AbortController();
    const handle: InteractionHandle = { id: `interaction-${++this.sequence}`, signal: this.controller.signal };
    this.attentionState.set(null);
    this.state.set({ ...options, ...handle });
    return handle;
  }

  private owns(handle: InteractionHandle): boolean {
    const state: InteractionState = this.current();
    return state.phase !== 'ready' && state.id === handle.id && !handle.signal.aborted;
  }
}
