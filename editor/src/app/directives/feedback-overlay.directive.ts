import { DomPortalOutlet, TemplatePortal } from '@angular/cdk/portal';
import { afterNextRender, DestroyRef, Directive, DOCUMENT, inject, TemplateRef, ViewContainerRef } from '@angular/core';

/** Render global feedback in a viewport overlay above the active modal. */
@Directive({ selector: 'ng-template[noriFeedbackOverlay]' })
export class FeedbackOverlayDirective {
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
    const observer: MutationObserver = new MutationObserver((): void => this.place());
    afterNextRender((): void => {
      this.place();
      this.outlet.attach(portal);
      observer.observe(this.document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ['open'] });
    });
    inject(DestroyRef).onDestroy((): void => {
      observer.disconnect();
      this.outlet.dispose();
      const animations: Animation[] = this.layer.getAnimations({ subtree: true });
      void Promise.allSettled(animations.map((animation): Promise<Animation> => animation.finished)).then((): void =>
        this.layer.remove(),
      );
    });
  }

  private place(): void {
    const modal: HTMLDialogElement | undefined = [...this.document.querySelectorAll<HTMLDialogElement>('dialog:modal')].at(-1);
    const parent: HTMLElement = modal ?? this.document.body;
    if (this.layer.parentElement !== parent) {
      if (this.layer.matches(':popover-open')) this.layer.hidePopover();
      parent.append(this.layer);
    }
    if (!this.layer.matches(':popover-open')) this.layer.showPopover();
  }
}
