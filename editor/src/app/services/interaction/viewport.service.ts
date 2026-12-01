import { DestroyRef, inject, Injectable, signal, type Signal, type WritableSignal } from '@angular/core';

const MINIMUM_WIDTH: number = 1280;
const MINIMUM_HEIGHT: number = 720;

/** Keeps the desktop editor inactive when its layout no longer fits. */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  private readonly query: MediaQueryList = window.matchMedia(
    `(width < ${String(MINIMUM_WIDTH)}px), (height < ${String(MINIMUM_HEIGHT)}px)`,
  );
  private readonly isTooSmall: WritableSignal<boolean> = signal(this.query.matches);

  public readonly isBlocked: Signal<boolean> = this.isTooSmall.asReadonly();

  public constructor() {
    const update: (event: MediaQueryListEvent) => void = (event: MediaQueryListEvent): void => {
      this.isTooSmall.set(event.matches);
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
