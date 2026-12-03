import { BreakpointObserver, type BreakpointState } from '@angular/cdk/layout';
import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  type ElementRef,
  viewChild,
  computed,
  afterNextRender,
  afterRenderEffect,
  Injector,
  effect,
  inject,
  signal,
  type WritableSignal,
  type Signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { TranslocoPipe } from '@jsverse/transloco';
import { LucideCircleExclamationPoint } from '@lucide/angular';
import { Dialog, DialogHeader, DialogBody, Message, type DialogPosition, type DialogCoordinates } from '@sushi-kit/angular';

import { DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { ApplicationState } from '../../../../states/application.state';
import { NodeColoursDialog } from '../../dialogs/node-colors/node-colors.dialog';

/** Opens shared dialogs before expanding their separate details surface. */
@Component({
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'nori-dialog-host',
  imports: [TranslocoPipe, NgComponentOutlet, Dialog, DialogHeader, DialogBody, Message, LucideCircleExclamationPoint],
  templateUrl: './dialog-host.component.html',
})
export class DialogHostComponent {
  protected readonly dialogs: DialogService = inject(DialogService);
  protected readonly appearance: ApplicationState = inject(ApplicationState);
  private readonly injector: Injector = inject(Injector);

  private readonly dialogBody: Signal<ElementRef<HTMLDivElement> | undefined> =
    viewChild<ElementRef<HTMLDivElement>>('dialogBody');

  protected readonly content: WritableSignal<OpenDialog | null> = signal(null);

  protected readonly frames: Signal<readonly OpenDialog[]> = computed((): readonly OpenDialog[] => {
    const content: OpenDialog | null = this.content();

    return content ? [content] : [];
  });
  protected readonly isSplitLayout: Signal<boolean> = computed((): boolean => this.content()?.layout === 'split');

  protected readonly isSettingsLayout: Signal<boolean> = computed((): boolean => this.content()?.size === 'settings');

  private readonly colourPosition: WritableSignal<DialogPosition> = signal('center');
  private sizeObserver: ResizeObserver | null = null;

  private readonly narrowViewport: Signal<BreakpointState | undefined> = toSignal(
    inject(BreakpointObserver).observe('(max-width: 52rem)'),
  );
  protected readonly dialogPosition: Signal<DialogPosition> = computed((): DialogPosition =>
    this.content()?.component === NodeColoursDialog
      ? this.colourPosition()
      : this.isSplitLayout() && this.narrowViewport()?.matches
        ? 'top'
        : 'center',
  );

  protected readonly isContentReady: WritableSignal<boolean> = signal(false);
  protected readonly isPositionReady: WritableSignal<boolean> = signal(false);

  public constructor() {
    this.trackPendingClose();
    inject(DestroyRef).onDestroy((): void => this.sizeObserver?.disconnect());
    effect((): void => {
      const current: OpenDialog | null = this.dialogs.current();

      this.isContentReady.set(false);
      this.isPositionReady.set(false);
      this.sizeObserver?.disconnect();
      this.colourPosition.set('center');

      if (!current) return;

      this.content.set(current);
      afterNextRender(
        (): void => {
          if (this.dialogs.current() !== current) return;

          // Sushi locks the dialog bounds on open. Render the projected content first.
          this.isContentReady.set(true);
          this.observeColourSize(current);
          afterNextRender(
            (): void => {
              if (this.dialogs.current() === current) this.isPositionReady.set(true);
            },
            { injector: this.injector },
          );
        },
        { injector: this.injector },
      );
    });
  }

  private trackPendingClose(): void {
    afterRenderEffect((): void => {
      const pending: boolean = this.dialogs.isPending();
      const close: HTMLButtonElement | null | undefined = this.dialogBody()
        ?.nativeElement.closest('dialog')
        ?.querySelector<HTMLButtonElement>('.sui-dialog-header__action');

      if (close) close.disabled = pending;
    });
  }

  private observeColourSize(current: OpenDialog): void {
    if (current.component !== NodeColoursDialog) return;

    const body: HTMLDivElement | undefined = this.dialogBody()?.nativeElement;
    const dialog: HTMLDialogElement | null | undefined = body?.closest('dialog');

    if (!body || !dialog) return;

    this.sizeObserver = new ResizeObserver((): void => {
      if (!dialog.open || this.dialogs.current() !== current) return;

      const viewport: Window | null = dialog.ownerDocument.defaultView;

      if (!viewport) return;

      const bounds: DOMRect = dialog.getBoundingClientRect();
      // Sushi locks the rendered bounds after positioning; compensate for the entrance scale.
      const scaleOffsetX: number = (dialog.offsetWidth - bounds.width) / 2;
      const scaleOffsetY: number = (dialog.offsetHeight - bounds.height) / 2;
      const position: DialogCoordinates = {
        left: Math.max(16, (viewport.innerWidth - dialog.offsetWidth) / 2) - scaleOffsetX,
        top: Math.max(16, (viewport.innerHeight - dialog.offsetHeight) / 2) - scaleOffsetY,
      };
      const previous: DialogPosition = this.colourPosition();

      if (typeof previous === 'string' || previous.left !== position.left || previous.top !== position.top) {
        this.colourPosition.set(position);
      }
    });
    this.sizeObserver.observe(body);
    this.sizeObserver.observe(dialog.ownerDocument.documentElement);
  }

  protected handleEscape(event: Event): void {
    if (!this.dialogs.isDetailsOpen()) return;

    event.preventDefault();
    event.stopPropagation();
    this.dialogs.isDetailsOpen.set(false);
  }

  protected handleClosed(dialog: Dialog, frame: OpenDialog): void {
    if (this.dialogs.current() === frame && this.dialogs.isPending()) {
      dialog.show();

      return;
    }

    this.dialogs.reportClosed(frame);

    if (this.dialogs.current() !== frame) {
      if (!this.dialogs.current() && this.content() === frame) this.content.set(null);

      return;
    }

    this.dialogs.close();
    this.content.set(null);
  }
}
