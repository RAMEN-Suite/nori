import { afterNextRender, DestroyRef, inject, Injector, signal, type Signal, type WritableSignal } from '@angular/core';

import { FieldValidationError } from '../../../../models/field-validation-error';
import { NameConflictError } from '../../../../models/name-conflict-error';
import { NameConflictFeedbackService } from '../../../../services/interaction/name-conflict-feedback.service';

/** State for one inline rename at a time: draft, saving flag, error and focus restoration. */
export class InlineRename<T> {
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private readonly injector: Injector = inject(Injector);
  private readonly saving: WritableSignal<boolean> = signal(false);
  private session: number = 0;
  private conflicts: NameConflictFeedbackService | undefined;
  public readonly error: WritableSignal<string | null> = signal(null);
  public readonly draft: WritableSignal<string> = signal('');
  public readonly isSaving: Signal<boolean> = this.saving.asReadonly();

  public constructor(
    private readonly target: WritableSignal<T | null>,
    private readonly context: () => unknown,
    private readonly reportError: (error: unknown) => void,
  ) {
    this.destroyRef.onDestroy((): void => this.conflicts?.dismiss());
  }

  public change(value: string): void {
    this.conflicts?.dismiss();
    this.draft.set(value);
    this.error.set(null);
  }

  public start(target: T, name: string): void {
    this.conflicts?.dismiss();
    this.session++;
    this.error.set(null);
    this.draft.set(name);
    this.target.set(target);
  }

  public cancel(): T | null {
    this.conflicts?.dismiss();
    const target: T | null = this.target();

    this.session++;
    this.target.set(null);

    return target;
  }

  public restoreFocus(resolve: () => HTMLElement | undefined | null): void {
    const session: number = this.session;
    const context: unknown = this.context();

    afterNextRender(
      (): void => {
        if (this.session === session && this.context() === context) resolve()?.focus();
      },
      { injector: this.injector },
    );
  }

  private isCurrent(session: number, context: unknown, target: T): boolean {
    return !this.destroyRef.destroyed && this.session === session && this.context() === context && this.target() === target;
  }

  public async save(persist: (target: T, name: string) => Promise<unknown>, finish: () => void): Promise<void> {
    const target: T | null = this.target();

    if (target === null || this.isSaving()) return;

    const name: string = this.draft().trim();

    if (!name) {
      finish();

      return;
    }

    const session: number = this.session;
    const context: unknown = this.context();

    this.saving.set(true);

    try {
      await persist(target, name);

      if (this.isCurrent(session, context, target)) {
        finish();
      }
    } catch (error: unknown) {
      this.handleError(error, this.isCurrent(session, context, target));
    } finally {
      this.saving.set(false);
    }
  }

  private handleError(error: unknown, isCurrent: boolean): void {
    if (error instanceof NameConflictError) {
      if (!isCurrent) return;

      this.conflicts = this.injector.get(NameConflictFeedbackService);
      this.conflicts.show(error, (): void => {
        this.cancel();
      });
    } else if (error instanceof FieldValidationError && error.field === 'name') {
      if (isCurrent) this.error.set(error.message);
    } else this.reportError(error);
  }
}
