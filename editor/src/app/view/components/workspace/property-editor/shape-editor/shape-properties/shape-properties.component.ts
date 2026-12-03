import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideCopy, LucideGripVertical, LucidePlus, LucideSettings2, LucideTrash } from '@lucide/angular';
import {
  DataTypes,
  ModelFactory,
  type Attribute,
  type AttributeInput,
  type Constraint,
  type Model,
} from '@ramen-suite/core/model';
import { Button, Input, OrderList, OrderListItemTemplate, type OrderListReorderEvent } from '@sushi-kit/angular';

import { IconTooltipDirective } from '../../../../../../directives/tooltip.directive';
import { FieldValidationError } from '../../../../../../models/field-validation-error';
import { DialogService } from '../../../../../../services/interaction/dialog.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../../../services/workspace/workspace.service';
import { dataTypeOptions, type DataTypeOption } from '../../../../../../utils/data-type-options';
import { errorMessage } from '../../../../../../utils/error-message';
import { availableName, copyName, PROPERTY_NAME_MAX_LENGTH } from '../../../../../../utils/model-names';
import { ConfirmationDialog, type ConfirmationOptions } from '../../../../dialogs/confirmation/confirmation.dialog';
import { DataTypesDialog } from '../../../../dialogs/data-types/data-types.dialog';
import { PropertyTypeComponent } from '../../property-list/property-type/property-type.component';

interface ShapePropertyError {
  readonly id: string;
  readonly field: string;
  readonly message: string;
}

interface ShapePropertyItem {
  readonly label: string;
  readonly value: string;
  readonly attribute: Attribute;
}

@Component({
  selector: 'nori-shape-properties',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    TranslocoDirective,
    Button,
    Input,
    OrderList,
    OrderListItemTemplate,
    IconTooltipDirective,
    PropertyTypeComponent,
    LucidePlus,
    LucideSettings2,
    LucideGripVertical,
    LucideTrash,
    LucideCopy,
  ],
  templateUrl: './shape-properties.component.html',
  styleUrl: './shape-properties.component.scss',
})
export class ShapePropertiesComponent {
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  private mutationQueue: Promise<void> = Promise.resolve();
  public readonly shapeId: InputSignal<string> = input.required();
  public readonly properties: InputSignal<readonly Attribute[]> = input.required();
  public readonly editable: InputSignal<boolean> = input(false);
  public readonly inspect: OutputEmitterRef<string> = output();
  public readonly isSaving: WritableSignal<boolean> = signal(false);
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector: Injector = inject(Injector);
  protected readonly nameDrafts: WritableSignal<Readonly<Record<string, string>>> = linkedSignal({
    source: this.shapeId,
    computation: (): Readonly<Record<string, string>> => ({}),
  });
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  protected readonly name: WritableSignal<string> = linkedSignal({ source: this.shapeId, computation: (): string => '' });
  protected readonly type: WritableSignal<string> = linkedSignal({
    source: this.shapeId,
    computation: (): 'String' => DataTypes.String,
  });
  protected readonly multiple: WritableSignal<boolean> = linkedSignal({
    source: this.shapeId,
    computation: (): boolean => false,
  });
  protected readonly error: WritableSignal<ShapePropertyError | null> = linkedSignal({
    source: this.shapeId,
    computation: (): null => null,
  });
  protected readonly items: Signal<readonly ShapePropertyItem[]> = computed(
    (): { label: string; value: string; attribute: Attribute }[] =>
      this.properties().map((attribute: Attribute): { label: string; value: string; attribute: Attribute } => ({
        label: attribute.name,
        value: attribute.id,
        attribute,
      })),
  );

  protected readonly types: Signal<readonly DataTypeOption[]> = computed((): DataTypeOption[] =>
    dataTypeOptions(
      this.workspace.queries.dataTypeSuggestions(),
      (modelId: string): string =>
        this.workspace.store.models().find((model: Model): boolean => model.id === modelId)?.name ?? modelId,
      this.translations.translate('editor.dataTypes.builtins'),
    ),
  );

  protected async reorder(event: OrderListReorderEvent<ShapePropertyItem>): Promise<void> {
    const items: ShapePropertyItem[] = [...this.items()];

    items.splice(event.previousIndex, 1);
    items.splice(event.currentIndex, 0, event.item);
    await this.mutate(async (shapeId: string): Promise<void> => {
      await this.workspace.actions.updateAnnotationShape(shapeId, {
        properties: items.map((item: ShapePropertyItem): Attribute => item.attribute),
      });
    });
  }

  protected async create(focusNext: boolean = true): Promise<void> {
    const name: string = this.name().trim();

    if (!name) return;

    await this.mutate(async (shapeId: string): Promise<void> => {
      await this.workspace.actions.saveShapeProperty(shapeId, {
        name,
        typeId: this.type(),
        bounds: { lowerBound: 0, upperBound: this.multiple() ? -1 : 1 },
      });

      if (this.shapeId() !== shapeId) return;

      this.name.set('');
      this.type.set(DataTypes.String);
      this.multiple.set(false);

      if (focusNext)
        afterNextRender(
          (): void => {
            this.element.nativeElement.querySelector<HTMLInputElement>('[data-new-shape-property]')?.focus();
          },
          { injector: this.injector },
        );
    }, 'new');
  }

  public async savePendingChanges(): Promise<void> {
    await this.mutationQueue;

    if (!this.destroyRef.destroyed && !this.error()) await this.create(false);
  }

  protected async changeNewType(typeId: string): Promise<void> {
    this.type.set(typeId);

    if (!this.error()) await this.create(false);
  }

  protected async changeNewArray(multiple: boolean): Promise<void> {
    this.multiple.set(multiple);

    if (!this.error()) await this.create(false);
  }

  protected leaveNew(event: FocusEvent): void {
    const row: Element | null = event.target instanceof Element ? event.target.closest('.new-shape-property') : null;

    if (row && event.relatedTarget instanceof globalThis.Node && row.contains(event.relatedTarget)) return;

    if (!this.error()) void this.create(false);
  }

  protected async update(property: Attribute, patch: Partial<AttributeInput>): Promise<void> {
    await this.mutate(async (shapeId: string): Promise<void> => {
      const current: Attribute = this.properties().find((item: Attribute): boolean => item.id === property.id) ?? property;

      await this.workspace.actions.saveShapeProperty(shapeId, { ...current, ...patch }, property.id);
    }, property.id);
  }

  public focusProperty(id: string, selectName: boolean = false): void {
    const row: HTMLElement | undefined = [
      ...this.element.nativeElement.querySelectorAll<HTMLElement>('[data-shape-property]'),
    ].find((item: HTMLElement): boolean => item.dataset['shapeProperty'] === id);
    const input: HTMLInputElement | null | undefined = row?.querySelector('input');

    input?.focus();

    if (selectName) input?.select();
  }

  protected changeName(property: Attribute, name: string): void {
    this.nameDrafts.update((values: Readonly<Record<string, string>>): Record<string, string> => ({
      ...values,
      [property.id]: name,
    }));
    this.error.set(null);
  }

  protected async saveName(property: Attribute, event?: Event): Promise<void> {
    event?.preventDefault();
    const name: string | undefined = this.nameDrafts()[property.id]?.trim();

    if (name === undefined || (this.error() && !event)) return;

    if (!name) {
      this.error.set({ id: property.id, field: 'name', message: this.translations.translate('editor.propertyNameRequired') });

      return;
    }

    if (name !== property.name) await this.update(property, { name });

    if (!this.error()) this.clearName(property.id);
  }

  private clearName(id: string): void {
    this.nameDrafts.update((values: Readonly<Record<string, string>>): Record<string, string> =>
      Object.fromEntries(Object.entries(values).filter(([key]: [string, string]): boolean => key !== id)),
    );
  }

  protected cancelName(property: Attribute, event: Event): void {
    event.stopPropagation();
    this.clearName(property.id);
    this.error.set(null);

    if (event.target instanceof HTMLElement) event.target.blur();
  }

  protected cancelNew(event: Event): void {
    event.stopPropagation();
    this.name.set('');
    this.type.set(DataTypes.String);
    this.multiple.set(false);
    this.error.set(null);
  }

  protected async changeArray(property: Attribute, multiple: boolean): Promise<void> {
    if (property.isKey || multiple === (property.bounds.upperBound !== 1)) return;

    await this.update(property, {
      bounds: { lowerBound: Math.min(property.bounds.lowerBound, 1), upperBound: multiple ? -1 : 1 },
    });
  }

  protected async details(id: string): Promise<void> {
    const shapeId: string = this.shapeId();

    await this.mutationQueue;

    if (this.destroyRef.destroyed || shapeId !== this.shapeId()) return;

    if (this.properties().some((item: Attribute): boolean => item.id === id)) this.inspect.emit(id);
  }

  protected async duplicate(property: Attribute): Promise<void> {
    await this.mutationQueue;
    property = this.properties().find((item: Attribute): boolean => item.id === property.id) ?? property;
    const names: ReadonlySet<string> = new Set(this.properties().map((item: Attribute): string => item.name));
    const name: string = availableName(
      copyName(property.name, PROPERTY_NAME_MAX_LENGTH),
      (candidate: string): boolean => names.has(candidate),
      PROPERTY_NAME_MAX_LENGTH,
    );
    const { id: _id, ...values }: Attribute = property;

    await this.mutate(async (shapeId: string): Promise<void> => {
      const copy: Attribute = await this.workspace.actions.saveShapeProperty(shapeId, {
        ...values,
        name,
        isKey: false,
        constraints: property.constraints?.map((rule: Constraint): Constraint => ({
          ...rule,
          id: ModelFactory.createIdentifier(),
        })),
      });

      afterNextRender(
        (): void => {
          this.focusProperty(copy.id, true);
        },
        { injector: this.injector },
      );
    }, property.id);
  }

  protected async remove(property: Attribute): Promise<void> {
    await this.mutationQueue;
    const shapeId: string = this.shapeId();
    const options: ConfirmationOptions = {
      title: this.translations.translate('editor.removeProperty'),
      message: { key: 'editor.confirmRemoveProperty', params: { name: property.name } },
      buttons: [
        [
          { label: this.translations.translate('common.cancel') },
          {
            label: this.translations.translate('editor.removeProperty'),
            severity: 'error',
            click: async (): Promise<void> => {
              if (this.shapeId() === shapeId)
                await this.mutate(async (): Promise<void> => {
                  await this.workspace.actions.removeShapeProperty(shapeId, property.id);
                });
            },
          },
        ],
      ],
    };

    this.dialogs.open(ConfirmationDialog, { size: 'compact', header: options.title, inputValues: { options } });
  }

  protected async manageDataTypes(typeRef: string): Promise<void> {
    await this.mutationQueue;
    this.dialogs.open(DataTypesDialog, {
      size: 'settings',
      headerKey: 'editor.dataTypes.settings',
      inputValues: { modelId: this.workspace.store.currentModel()?.id, typeRef },
    });
  }

  private mutate(action: (shapeId: string) => Promise<void>, id: string = 'form'): Promise<void> {
    const context: WorkspaceContext | null = this.workspace.context();
    const shapeId: string = this.shapeId();

    if (!context || !this.editable()) return Promise.resolve();

    this.mutationQueue = this.mutationQueue.then(async (): Promise<void> => {
      if (!this.workspace.isCurrent(context) || this.shapeId() !== shapeId) return;

      this.isSaving.set(true);
      this.error.set(null);

      try {
        await action(shapeId);
      } catch (error: unknown) {
        if (this.workspace.isCurrent(context) && this.shapeId() === shapeId)
          this.error.set({
            id,
            field: error instanceof FieldValidationError ? error.field : 'row',
            message: errorMessage(error, this.translations),
          });
      } finally {
        this.isSaving.set(false);
      }
    });

    return this.mutationQueue;
  }
}
