import { inject, Injectable, signal, type Type, type WritableSignal } from '@angular/core';
import { filter, firstValueFrom, Subject } from 'rxjs';

import { TranslocoService } from '@jsverse/transloco';

export type DialogSize = 'compact' | 'form' | 'settings';

export interface DialogOptions {
  readonly layout?: 'split';
  readonly size?: DialogSize;
  readonly detailsOpen?: boolean;
  readonly closeOnBackdrop?: boolean;
  readonly header?: string;
  readonly headerKey?: string;
  readonly width?: string;
  readonly inputValues?: Record<string, unknown>;
}

export interface DialogRef {
  close(): void;
}

export interface OpenDialog {
  readonly layout?: 'split';
  readonly size?: DialogSize;
  readonly component: Type<unknown>;
  readonly closeOnBackdrop: boolean;
  readonly title: string;
  readonly titleKey: string | null;
  readonly width: string | null;
  readonly inputs: Record<string, unknown>;
}

const dialogWidths: Record<DialogSize, string | null> = {
  compact: 'var(--nori-dialog-width-compact)',
  form: null,
  settings: 'var(--nori-dialog-width-settings)',
};

function dialogLayout(component: Type<unknown>, options: DialogOptions): DialogOptions['layout'] {
  return options.layout ?? ('dialogLayout' in component && component.dialogLayout === 'split' ? 'split' : undefined);
}

/** Owns the active dialog and its pending/error state. */
@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly closed: Subject<OpenDialog> = new Subject();
  public readonly current: WritableSignal<OpenDialog | null> = signal(null);
  public readonly isDetailsOpen: WritableSignal<boolean> = signal(false);
  public readonly error: WritableSignal<string | null> = signal(null);
  public readonly isPending: WritableSignal<boolean> = signal(false);

  public open(component: Type<unknown>, options: DialogOptions = {}): DialogRef {
    this.error.set(null);
    this.isDetailsOpen.set(options.detailsOpen ?? false);

    const layout: DialogOptions['layout'] = dialogLayout(component, options);
    const dialog: OpenDialog = {
      layout,
      component,
      closeOnBackdrop: options.closeOnBackdrop ?? false,
      title: options.header ?? '',
      titleKey: options.headerKey ?? null,
      size: options.size,
      width: options.width ?? (layout === 'split' ? '24rem' : options.size ? dialogWidths[options.size] : null),
      inputs: options.inputValues ?? {},
    };

    this.current.set(dialog);

    return {
      close: (): void => {
        if (this.current() === dialog) this.close();
      },
    };
  }

  public close(): void {
    if (!this.isPending()) this.current.set(null);
  }

  /** Waits for the native dialog to finish restoring focus before a workflow moves it elsewhere. */
  public async closeAndWait(): Promise<boolean> {
    const dialog: OpenDialog | null = this.current();

    if (this.isPending()) return false;

    if (!dialog) return true;

    const completion: Promise<OpenDialog> = firstValueFrom(
      this.closed.pipe(filter((closed: OpenDialog): boolean => closed === dialog)),
    );

    this.close();
    await completion;

    return true;
  }

  public reportClosed(dialog: OpenDialog): void {
    this.closed.next(dialog);
  }

  public async run(action: () => Promise<void>, options: { closeOnSuccess?: boolean } = {}): Promise<boolean> {
    if (this.isPending()) return false;

    this.isPending.set(true);
    this.error.set(null);

    try {
      await action();

      if (options.closeOnSuccess !== false) this.current.set(null);

      return true;
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : this.translations.translate('common.notificationTitles.error'));

      return false;
    } finally {
      this.isPending.set(false);
    }
  }
}
