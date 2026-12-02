import { DestroyRef, inject, Injectable, signal, type Signal, type WritableSignal } from '@angular/core';

/** Keeps the desktop editor inactive on touch-only devices without mouse or trackpad input. */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  private readonly query: MediaQueryList = window.matchMedia('(hover: none) and (pointer: coarse) and (any-hover: none)');
  private readonly isTouchOnly: WritableSignal<boolean> = signal(this.query.matches);

  public readonly isBlocked: Signal<boolean> = this.isTouchOnly.asReadonly();

  public constructor() {
    const update: (event: MediaQueryListEvent) => void = (event: MediaQueryListEvent): void => {
      this.isTouchOnly.set(event.matches);
    };
    const guardShortcuts: (event: KeyboardEvent) => void = (event: KeyboardEvent): void => {
      if (!this.isBlocked()) return;

      event.stopImmediatePropagation();

      // WebKit can undo a previous text edit even after focus has left the editor.
      if ((event.ctrlKey || event.metaKey) && ['z', 'y'].includes(event.key.toLowerCase())) event.preventDefault();
    };

    this.query.addEventListener('change', update);
    document.addEventListener('keydown', guardShortcuts, true);

    inject(DestroyRef).onDestroy((): void => {
      this.query.removeEventListener('change', update);
      document.removeEventListener('keydown', guardShortcuts, true);
    });
  }
}
