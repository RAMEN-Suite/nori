import { inject, Injectable } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import { ModelFactory, type Attribute, type Constraint } from '@ramen-suite/core/model';
import { type AnnotationShape, type AnnotationShapeRelation } from '@ramen-suite/core/ramen';

import { availableName, copyName } from '../../../utils/model-names';
import { AnnotationTransferDialog } from '../../../view/components/dialogs/annotation-transfer/annotation-transfer.dialog';
import { ConfirmationDialog, type ConfirmationOptions } from '../../../view/components/dialogs/confirmation/confirmation.dialog';
import { DialogService } from '../../interaction/dialog.service';
import { WorkspaceService } from '../workspace.service';

export type ShapeRemoval = 'shape' | 'property' | 'relation';

export interface AnnotationRemovalTarget {
  readonly shape: AnnotationShape;
  readonly propertyId: string | null;
  readonly relationIndex: number;
  readonly isCurrent: () => boolean;
  readonly completed: () => void;
}

/** Coordinates annotation exchange and confirmed removals without owning editor selection or drafts. */
@Injectable({ providedIn: 'root' })
export class AnnotationManagementService {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);

  public openTransfer(mode: 'import' | 'export', nodeId: string): void {
    this.dialogs.open(AnnotationTransferDialog, {
      width: '30rem',
      headerKey: `editor.shapes.transfer.${mode}`,
      inputValues: { nodeId, mode },
    });
  }

  public removeAll(nodeId: string, count: number, isCurrent: () => boolean, completed: () => void): void {
    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.shapes.deleteAllTitle'),
      note: this.translations.translate('editor.shapes.deleteAllNote'),
      message: {
        key: 'editor.shapes.deleteAllMessage',
        params: {
          annotations: this.translations.translate(count === 1 ? 'editor.shapes.deleteOne' : 'editor.shapes.deleteMany', {
            count,
          }),
        },
      },
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          {
            label: this.translations.translate('editor.shapes.transfer.deleteAll'),
            severity: 'error',
            click: async (): Promise<void> => {
              if (!isCurrent()) return;

              await this.workspace.actions.removeNodeAnnotations(nodeId);

              if (isCurrent()) completed();
            },
          },
        ],
      ],
    };

    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }

  public confirmRemoval(removal: ShapeRemoval, target: AnnotationRemovalTarget): void {
    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.shapes.removeTitles.' + removal),
      message: { key: 'editor.shapes.remove.' + removal, params: { name: target.shape.type } },
      note: removal === 'shape' ? this.translations.translate('editor.shapes.removeShapeNote') : undefined,
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          {
            label: this.translations.translate('editor.shapes.removeAction'),
            severity: 'error',
            click: (): Promise<void> => this.remove(removal, target),
          },
        ],
      ],
    };

    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }

  public duplicate(nodeId: string, shape: AnnotationShape, types: readonly string[], maximum: number): Promise<AnnotationShape> {
    const names: ReadonlySet<string> = new Set(types);
    const type: string = availableName(copyName(shape.type, maximum), (name: string): boolean => names.has(name), maximum);

    return this.workspace.actions.createAnnotationShape({
      nodeId,
      type,
      description: shape.description,
      relations: shape.relations,
      properties: shape.properties.map((property: Attribute): Attribute => ({
        ...property,
        id: ModelFactory.createIdentifier(),
        constraints: property.constraints?.map((constraint: Constraint): Constraint => ({
          ...constraint,
          id: ModelFactory.createIdentifier(),
        })),
      })),
    });
  }

  private async remove(removal: ShapeRemoval, target: AnnotationRemovalTarget): Promise<void> {
    if (!target.isCurrent()) return;

    if (removal === 'shape') await this.workspace.actions.removeAnnotationShape(target.shape.id);
    else if (removal === 'property') await this.workspace.actions.removeShapeProperty(target.shape.id, target.propertyId ?? '');
    else
      await this.workspace.actions.updateAnnotationShape(target.shape.id, {
        relations: target.shape.relations.filter(
          (_item: AnnotationShapeRelation, index: number): boolean => index !== target.relationIndex,
        ),
      });

    if (target.isCurrent()) target.completed();
  }
}
