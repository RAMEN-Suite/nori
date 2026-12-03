import { effect, inject, Injectable, Injector, type EffectRef } from '@angular/core';

import { ModelRef, type Attribute, type AttributeInput } from '@ramen-suite/core/model';
import { TranslocoService } from '@jsverse/transloco';

import { ProjectService } from '../../projects/project.service';
import { type AffectedProperty } from '../../../utils/removal-summary';
import { FieldValidationError } from '../../../models/field-validation-error';
import { DialogService, type OpenDialog } from '../../interaction/dialog.service';
import { WorkspaceService, type WorkspaceContext } from '../workspace.service';
import {
  planAnnotationPropertySharing,
  type AnnotationPropertySharingPlan,
  type SharedAnnotationProperty,
} from '../../../utils/annotations/property-sharing';
import { ConfirmationDialog, type ConfirmationOptions } from '../../../view/components/dialogs/confirmation/confirmation.dialog';
import { type ModelRecord } from '../../../models/model-record';

/** Creates and renames annotation properties that several shapes share, with a confirmation when definitions differ. */
@Injectable({ providedIn: 'root' })
export class AnnotationPropertySharingService {
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly projects: ProjectService = inject(ProjectService);
  private readonly injector: Injector = inject(Injector);

  public nameError(nodeId: string, input: AttributeInput, allowReplacement: boolean = false): string | null {
    const plan: AnnotationPropertySharingPlan = planAnnotationPropertySharing(this.workspace.store.getDraft(), nodeId, [input]);

    if (plan.inherited.length)
      return this.translations.translate('editor.sharedAnnotationProperty.inherited', { names: plan.inherited.join(', ') });

    return !allowReplacement && plan.properties.length
      ? this.translations.translate('editor.sharedAnnotationProperty.conflict', {
          name: input.name,
          count: plan.properties.length,
        })
      : null;
  }

  public needsConfirmation(nodeId: string, inputs: readonly AttributeInput[]): boolean {
    return planAnnotationPropertySharing(this.workspace.store.getDraft(), nodeId, inputs).properties.length > 0;
  }

  public async create(nodeId: string, inputs: readonly AttributeInput[]): Promise<readonly Attribute[] | null> {
    const context: WorkspaceContext | null = this.workspace.context();

    if (!context) return null;

    const plan: AnnotationPropertySharingPlan = planAnnotationPropertySharing(this.workspace.store.getDraft(), nodeId, inputs);

    if (plan.inherited.length)
      throw new FieldValidationError(
        'name',
        this.translations.translate('editor.sharedAnnotationProperty.inherited', { names: plan.inherited.join(', ') }),
      );

    const single: AttributeInput | undefined = inputs[0];

    if (!plan.properties.length)
      return inputs.length === 1 && single
        ? [await this.workspace.actions.createAttribute(nodeId, single)]
        : this.workspace.actions.createAttributes(nodeId, inputs);

    return this.confirm(nodeId, inputs, plan, context);
  }

  public async rename(nodeId: string, property: Attribute, name: string): Promise<boolean> {
    const context: WorkspaceContext | null = this.workspace.context();

    if (!context) return false;

    const { id: _id, ...definition }: Attribute = property;
    const inputs: readonly AttributeInput[] = [{ ...definition, name }];
    const plan: AnnotationPropertySharingPlan = planAnnotationPropertySharing(this.workspace.store.getDraft(), nodeId, inputs);

    if (plan.inherited.length)
      throw new FieldValidationError(
        'name',
        this.translations.translate('editor.sharedAnnotationProperty.inherited', { names: plan.inherited.join(', ') }),
      );

    if (!plan.properties.length) {
      await this.workspace.actions.updateAttribute(nodeId, property.id, { name });

      return true;
    }

    return (await this.confirm(nodeId, inputs, plan, context, property.id)) !== null;
  }

  private changes(plan: AnnotationPropertySharingPlan, context: WorkspaceContext): AffectedProperty[] {
    return plan.properties.map((item: SharedAnnotationProperty): AffectedProperty => {
      const record: ReturnType<ProjectService['records']>[number] | undefined = this.projects
        .records()
        .find((record: ModelRecord): boolean => record.gmodel.id === item.modelId);
      const nodeId: string = ModelRef.isQualified(item.nodeId) ? item.nodeId : ModelRef.qualify(item.modelId, item.nodeId);

      return {
        name: this.workspace.queries.resolveNodeLabel(nodeId),
        nodeId: item.nodeId,
        attributeId: item.property.id,
        property: item.property.name,
        shapeId: item.shapeId,
        shapeType: item.shapeName,
        shapeDescription: item.shapeDescription,
        modelName: record?.name ?? item.modelId,
        modelLevelIndex: record?.levelIndex ?? null,
        previousType: this.workspace.queries.resolveTypeLabel(item.property.typeId),
        replacementType: '',
        location: record
          ? {
              projectId: context.projectId,
              levelIndex: record.levelIndex,
              nodeId: ModelRef.localId(item.nodeId),
              shapeId: item.shapeId,
              attributeId: item.property.id,
            }
          : undefined,
      };
    });
  }

  private confirmationOptions(
    nodeId: string,
    plan: AnnotationPropertySharingPlan,
    context: WorkspaceContext,
    apply: () => Promise<void>,
  ): ConfirmationOptions {
    return {
      title: this.translations.translate('editor.sharedAnnotationProperty.title'),
      message: {
        key: 'editor.sharedAnnotationProperty.message',
        params: {
          name: this.workspace.queries.resolveNodeLabel(nodeId),
          properties: [...new Set(plan.properties.map((item: SharedAnnotationProperty): string => item.property.name))].join(
            ', ',
          ),
        },
      },
      note: this.translations.translate('editor.sharedAnnotationProperty.undo'),
      affectedProperties: this.changes(plan, context),
      propertyLabels: {
        singular: 'editor.sharedAnnotationProperty.affectedProperty',
        plural: 'editor.sharedAnnotationProperty.affectedProperties',
        title: 'editor.sharedAnnotationProperty.propertiesTitle',
      },
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          {
            label: this.translations.translate('editor.sharedAnnotationProperty.confirm'),
            icon: 'layers',
            severity: 'primary',
            variant: 'outlined',
            click: apply,
          },
        ],
      ],
    };
  }

  private confirm(
    nodeId: string,
    inputs: readonly AttributeInput[],
    plan: AnnotationPropertySharingPlan,
    context: WorkspaceContext,
    attributeId?: string,
  ): Promise<readonly Attribute[] | null> {
    return new Promise(
      (resolve: (value: readonly Attribute[] | PromiseLike<readonly Attribute[] | null> | null) => void): void => {
        const complete: (result: readonly Attribute[] | null) => void = (result: readonly Attribute[] | null): void => {
          watcher.destroy();
          resolve(result);
        };
        const apply: () => Promise<void> = async (): Promise<void> => {
          if (!this.workspace.isCurrent(context) || this.workspace.store.currentNodeId() !== nodeId)
            throw new Error(this.translations.translate('editor.sharedAnnotationProperty.changed'));

          complete(await this.workspace.actions.shareAnnotationProperties(nodeId, inputs, plan.signature, attributeId));
        };
        const options: ConfirmationOptions = this.confirmationOptions(nodeId, plan, context, apply);

        this.dialogs.open(ConfirmationDialog, {
          size: 'compact',
          closeOnBackdrop: true,
          header: options.title,
          inputValues: { options },
        });
        const dialog: OpenDialog | null = this.dialogs.current();
        const watcher: EffectRef = effect(
          (): void => {
            if (this.dialogs.current() !== dialog) complete(null);
          },
          { injector: this.injector },
        );
      },
    );
  }
}
