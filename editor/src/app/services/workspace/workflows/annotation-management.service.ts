import { inject, Injectable } from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';
import { ModelFactory, type Attribute, type Constraint } from '@ramen-suite/core/model';
import { type AnnotationShape, type AnnotationShapeRelation } from '@ramen-suite/core/ramen';

import { availableName, copyName } from '../../../utils/model-names';
import { AnnotationTransferDialog } from '../../../view/components/dialogs/annotation-transfer/annotation-transfer.dialog';
import { type ConfirmationOptions } from '../../../view/components/dialogs/confirmation/confirmation.dialog';
import { DialogService } from '../../interaction/dialog.service';
import { WorkspaceService, type WorkspaceContext } from '../workspace.service';

export type ShapeRemoval = 'shape' | 'property' | 'relation';

export interface AnnotationRemovalTarget {
  readonly shape: AnnotationShape;
  readonly propertyId: string | null;
  readonly relationIndex: number;
}

/** Coordinates annotation exchange and confirmed removals without owning editor selection or drafts. */
@Injectable({ providedIn: 'root' })
export class AnnotationManagementService {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);

  public openTransfer(mode: 'import' | 'export', nodeId: string): void {
    this.dialogs.open(AnnotationTransferDialog, {
      size: 'edit',
      headerKey: `editor.shapes.transfer.${mode}`,
      inputValues: { nodeId, mode },
    });
  }

  public async removeAll(nodeId: string, count: number): Promise<boolean> {
    const context: WorkspaceContext | null = this.workspace.context();

    if (!context) return false;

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
              if (!this.isCurrent(context, nodeId)) return;

              await this.workspace.actions.removeNodeAnnotations(nodeId);
            },
          },
        ],
      ],
    };

    const confirmed: boolean = await this.dialogs.confirmAndWait(options);

    return confirmed && this.isCurrent(context, nodeId);
  }

  public async confirmRemoval(removal: ShapeRemoval, target: AnnotationRemovalTarget): Promise<boolean> {
    const context: WorkspaceContext | null = this.workspace.context();
    const nodeId: string | null = this.workspace.store.currentNodeId();

    if (!context || !nodeId) return false;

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
            click: async (): Promise<void> => {
              if (this.isCurrent(context, nodeId)) await this.remove(removal, target);
            },
          },
        ],
      ],
    };

    const confirmed: boolean = await this.dialogs.confirmAndWait(options);

    return confirmed && this.isCurrent(context, nodeId);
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

  private isCurrent(context: WorkspaceContext, nodeId: string): boolean {
    return this.workspace.isCurrent(context) && this.workspace.store.currentNodeId() === nodeId;
  }

  private async remove(removal: ShapeRemoval, target: AnnotationRemovalTarget): Promise<void> {
    if (removal === 'shape') await this.workspace.actions.removeAnnotationShape(target.shape.id);
    else if (removal === 'property') await this.workspace.actions.removeShapeProperty(target.shape.id, target.propertyId ?? '');
    else
      await this.workspace.actions.updateAnnotationShape(target.shape.id, {
        relations: target.shape.relations.filter(
          (_item: AnnotationShapeRelation, index: number): boolean => index !== target.relationIndex,
        ),
      });
  }
}
