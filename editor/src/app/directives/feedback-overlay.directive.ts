import { DomPortalOutlet, TemplatePortal } from '@angular/cdk/portal';
import {
  afterNextRender,
  DestroyRef,
  Directive,
  DOCUMENT,
  effect,
  inject,
  input,
  type InputSignal,
  TemplateRef,
  ViewContainerRef,
} from '@angular/core';

/** Keep workspace feedback in the top layer without restarting it when a modal changes. */
@Directive({ selector: 'ng-template[noriFeedbackOverlay]' })
export class FeedbackOverlayDirective {
  public readonly noriFeedbackOverlay: InputSignal<boolean> = input(true);
  private readonly document: Document = inject(DOCUMENT);
  private readonly layer: HTMLElement = this.document.createElement('div');
  private readonly outlet: DomPortalOutlet = new DomPortalOutlet(this.layer);

  public constructor() {
    const portal: TemplatePortal<unknown> = new TemplatePortal(
      inject<TemplateRef<unknown>>(TemplateRef),
      inject(ViewContainerRef),
    );

    this.layer.popover = 'manual';
    this.layer.className = 'nori-feedback-overlay';
    effect((): void => {
      this.layer.style.visibility = this.noriFeedbackOverlay() ? '' : 'hidden';
    });
    const observer: MutationObserver = new MutationObserver((): void => this.place());

    afterNextRender((): void => {
      this.place();
      this.outlet.attach(portal);
      observer.observe(this.document.body, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeFilter: ['open', 'data-closing'],
      });
    });
    inject(DestroyRef).onDestroy((): void => {
      observer.disconnect();
      this.outlet.dispose();
      const animations: Animation[] = this.layer.getAnimations({ subtree: true });

      void Promise.allSettled(animations.map((animation: Animation): Promise<Animation> => animation.finished)).then((): void =>
        this.layer.remove(),
      );
    });
  }

  private place(): void {
    // Closing dialogs fade their descendants too; feedback must leave before that fade starts.
    const modal: HTMLDialogElement | undefined = [
      ...this.document.querySelectorAll<HTMLDialogElement>('dialog:modal:not([data-closing])'),
    ].at(-1);
    const parent: HTMLElement = modal ?? this.document.body;

    if (this.layer.parentElement !== parent) {
      // Preserve popover state and running animations while moving into/out of a modal.
      if (this.layer.isConnected && typeof parent.moveBefore === 'function') parent.moveBefore(this.layer, null);
      else parent.append(this.layer);

      // A newly opened modal is above existing popovers in the top-layer stack.
      if (modal && this.layer.matches(':popover-open')) this.layer.hidePopover();
    }

    if (!this.layer.matches(':popover-open')) this.layer.showPopover();
  }
}
