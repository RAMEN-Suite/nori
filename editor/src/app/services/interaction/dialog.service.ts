import { inject, Injectable, InjectionToken, signal, type Type, type WritableSignal } from '@angular/core';
import { filter, firstValueFrom, Subject } from 'rxjs';

import { TranslocoService } from '@jsverse/transloco';

import { errorMessage } from '../../utils/error-message';
import {
  type ConfirmationButton,
  type ConfirmationOptions,
} from '../../view/components/dialogs/confirmation/confirmation.dialog';

/** Supplied by the application, keeping dialog state independent of dialog components. */
export const CONFIRMATION_DIALOG: InjectionToken<Type<unknown>> = new InjectionToken('Nori confirmation dialog');

export type DialogSize = 'compact' | 'form' | 'settings' | 'edit';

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
  edit: 'var(--nori-dialog-width-edit)',
};

function dialogLayout(component: Type<unknown>, options: DialogOptions): DialogOptions['layout'] {
  return options.layout ?? ('dialogLayout' in component && component.dialogLayout === 'split' ? 'split' : undefined);
}

/** Owns the active dialog and its pending/error state. */
@Injectable({ providedIn: 'root' })
export class DialogService {
  private readonly confirmation: Type<unknown> | null = inject(CONFIRMATION_DIALOG, { optional: true });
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

  /** Opens a confirmation with the shared size and title defaults. */
  public confirm(
    options: ConfirmationOptions,
    presentation: Pick<DialogOptions, 'closeOnBackdrop' | 'headerKey'> = {},
  ): DialogRef {
    if (!this.confirmation) throw new Error('No confirmation dialog has been registered.');

    return this.open(this.confirmation, {
      ...presentation,
      size: 'compact',
      header: options.title,
      inputValues: { options },
    });
  }

  /** Resolves after the native confirmation closes; cancellation never counts as a completed action. */
  public async confirmAndWait(options: ConfirmationOptions): Promise<boolean> {
    const result: { completed: boolean } = { completed: false };
    const buttons: ConfirmationButton[][] = options.buttons.map((group: ConfirmationButton[]): ConfirmationButton[] =>
      group.map((button: ConfirmationButton): ConfirmationButton =>
        button.click
          ? {
              ...button,
              click: async (): Promise<void> => {
                await button.click?.();
                result.completed = true;
              },
            }
          : button,
      ),
    );

    this.confirm({ ...options, buttons });
    const dialog: OpenDialog | null = this.current();

    await firstValueFrom(this.closed.pipe(filter((closed: OpenDialog): boolean => closed === dialog)));

    return result.completed;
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
      this.error.set(errorMessage(error, this.translations));

      return false;
    } finally {
      this.isPending.set(false);
    }
  }
}
