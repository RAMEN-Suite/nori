import { ChangeDetectionStrategy, Component, inject, input, viewChild, type InputSignal, type Signal } from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { Button } from '@sushi-kit/angular';
import type { AnnotationShape } from '@ramen-suite/core/ramen';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ShapeRelationFormComponent } from '../../workspace/property-editor/shape-editor/shape-relation-form.component';

@Component({
  selector: 'nori-annotation-relation-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, Button, ShapeRelationFormComponent],
  template: `
    <div *transloco="let t" class="nori-dialog-content">
      <div class="nori-dialog-scroll">
        <nori-shape-relation-form
          [shape]="shape()"
          [ownerModelId]="ownerModelId()"
          [index]="index()"
          [editable]="editable()"
          (saved)="dialogs.current.set(null)"
          (submitRequested)="save()"
        />
      </div>
      @if (editable()) {
        <footer class="nori-dialog-actions">
          <button
            suiButton
            size="sm"
            severity="neutral"
            variant="text"
            [disabled]="dialogs.isPending()"
            (click)="dialogs.close()"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            suiButton
            size="sm"
            [loading]="dialogs.isPending()"
            [disabled]="dialogs.isPending() || !form()?.canSubmit()"
            (click)="save()"
          >
            {{ t(index() < 0 ? 'editor.shapes.addRelation' : 'editor.shapes.saveRelation') }}
          </button>
        </footer>
      }
    </div>
  `,
})
export class AnnotationRelationDialog {
  protected readonly dialogs: DialogService = inject(DialogService);
  protected readonly form: Signal<ShapeRelationFormComponent | undefined> = viewChild(ShapeRelationFormComponent);
  public readonly shape: InputSignal<AnnotationShape> = input.required<AnnotationShape>();
  public readonly ownerModelId: InputSignal<string> = input.required<string>();
  public readonly index: InputSignal<number> = input(-1);
  public readonly editable: InputSignal<boolean> = input(true);

  protected async save(): Promise<void> {
    if (this.dialogs.isPending()) return;
    this.dialogs.isPending.set(true);
    try {
      await this.form()?.commit();
    } finally {
      this.dialogs.isPending.set(false);
    }
  }
}
