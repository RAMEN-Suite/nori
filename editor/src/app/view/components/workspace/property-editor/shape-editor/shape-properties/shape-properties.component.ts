import {
  ChangeDetectionStrategy,
  afterNextRender,
  ElementRef,
  Injector,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  type InputSignal,
  type Signal,
  type WritableSignal,
  type OutputEmitterRef,
  DestroyRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePlus, LucideSettings2, LucideTrash, LucideCopy, LucideGripVertical } from '@lucide/angular';
import { Button, Input, OrderList, OrderListItemTemplate, type OrderListReorderEvent } from '@sushi-kit/angular';
import { DataTypes, ModelFactory, type Attribute, type AttributeInput } from '@ramen-suite/core/model';
import { FieldValidationError } from '../../../../../../models/field-validation-error';
import { dataTypeOptions, type DataTypeOption } from '../../../../../../utils/data-type-options';
import { WorkspaceService, type WorkspaceContext } from '../../../../../../services/workspace/workspace.service';
import { DialogService } from '../../../../../../services/interaction/dialog.service';
import { IconTooltipDirective } from '../../../../../../directives/tooltip.directive';
import { ConfirmationDialog, type ConfirmationOptions } from '../../../../dialogs/confirmation/confirmation.dialog';
import { DataTypesDialog } from '../../../../dialogs/data-types/data-types.dialog';
import { PropertyTypeComponent } from '../../property-list/property-type/property-type.component';
import { availableName, copyName, PROPERTY_NAME_MAX_LENGTH } from '../../../../../../utils/model-names';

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

/** Reorderable property list of an annotation shape. */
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
    computation: () => ({}),
  });
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly dialogs: DialogService = inject(DialogService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  protected readonly name: WritableSignal<string> = linkedSignal({ source: this.shapeId, computation: () => '' });
  protected readonly type: WritableSignal<string> = linkedSignal({ source: this.shapeId, computation: () => DataTypes.String });
  protected readonly multiple: WritableSignal<boolean> = linkedSignal({ source: this.shapeId, computation: () => false });
  protected readonly error: WritableSignal<ShapePropertyError | null> = linkedSignal({
    source: this.shapeId,
    computation: () => null,
  });
  protected readonly items: Signal<readonly ShapePropertyItem[]> = computed(() =>
    this.properties().map((attribute) => ({ label: attribute.name, value: attribute.id, attribute })),
  );

  protected readonly types: Signal<readonly DataTypeOption[]> = computed(() =>
    dataTypeOptions(
      this.workspace.queries.dataTypeSuggestions(),
      (modelId) => this.workspace.store.models().find((model) => model.id === modelId)?.name ?? modelId,
      this.translations.translate('editor.dataTypes.builtins'),
    ),
  );

  protected async reorder(event: OrderListReorderEvent<ShapePropertyItem>): Promise<void> {
    const items: ShapePropertyItem[] = [...this.items()];
    items.splice(event.previousIndex, 1);
    items.splice(event.currentIndex, 0, event.item);
    await this.mutate(async (shapeId) => {
      await this.workspace.actions.updateAnnotationShape(shapeId, { properties: items.map((item) => item.attribute) });
    });
  }

  protected async create(focusNext: boolean = true): Promise<void> {
    const name: string = this.name().trim();
    if (!name) return;
    await this.mutate(async (shapeId) => {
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

  protected leaveNew(event: FocusEvent): void {
    const row: Element | null = event.target instanceof Element ? event.target.closest('.new-shape-property') : null;
    if (row && event.relatedTarget instanceof globalThis.Node && row.contains(event.relatedTarget)) return;
    if (!this.error()) void this.create(false);
  }

  protected async update(property: Attribute, patch: Partial<AttributeInput>): Promise<void> {
    await this.mutate(async (shapeId) => {
      const current: Attribute = this.properties().find((item) => item.id === property.id) ?? property;
      await this.workspace.actions.saveShapeProperty(shapeId, { ...current, ...patch }, property.id);
    }, property.id);
  }

  public focusProperty(id: string, selectName: boolean = false): void {
    const row: HTMLElement | undefined = [
      ...this.element.nativeElement.querySelectorAll<HTMLElement>('[data-shape-property]'),
    ].find((item) => item.dataset['shapeProperty'] === id);
    const input: HTMLInputElement | null | undefined = row?.querySelector('input');
    input?.focus();
    if (selectName) input?.select();
  }

  protected changeName(property: Attribute, name: string): void {
    this.nameDrafts.update((values) => ({ ...values, [property.id]: name }));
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
    this.nameDrafts.update((values) => Object.fromEntries(Object.entries(values).filter(([key]) => key !== id)));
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
    if (this.properties().some((item) => item.id === id)) this.inspect.emit(id);
  }

  protected async duplicate(property: Attribute): Promise<void> {
    await this.mutationQueue;
    property = this.properties().find((item) => item.id === property.id) ?? property;
    const names: ReadonlySet<string> = new Set(this.properties().map((item) => item.name));
    const name: string = availableName(
      copyName(property.name, PROPERTY_NAME_MAX_LENGTH),
      (candidate: string): boolean => names.has(candidate),
      PROPERTY_NAME_MAX_LENGTH,
    );
    const { id: _id, ...values }: Attribute = property;
    await this.mutate(async (shapeId) => {
      const copy: Attribute = await this.workspace.actions.saveShapeProperty(shapeId, {
        ...values,
        name,
        isKey: false,
        constraints: property.constraints?.map((rule) => ({ ...rule, id: ModelFactory.createIdentifier() })),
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
                await this.mutate(async () => {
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
            message: error instanceof Error ? error.message : String(error),
          });
      } finally {
        this.isSaving.set(false);
      }
    });
    return this.mutationQueue;
  }
}
