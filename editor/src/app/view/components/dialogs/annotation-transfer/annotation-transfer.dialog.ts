import {
  afterNextRender,
  ChangeDetectionStrategy,
  DestroyRef,
  ElementRef,
  Injector,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  untracked,
  signal,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import {
  LucideCheck,
  LucideSearch,
  LucideFileOutput,
  LucideFileInput,
  LucidePlus,
  LucideRefreshCw,
  LucideTriangleExclamationPoint,
  LucideTags,
  LucideListChecks,
  LucideListX,
} from '@lucide/angular';
import { Button, List, ListItemTemplate, Message, Spinner } from '@sushi-kit/angular';
import { type Attribute, type DataType, type DataTypeSuggestion, type Model } from '@ramen-suite/core/model';
import { RamenModelFormat, type RamenFile, type AnnotationShape } from '@ramen-suite/core/ramen';

import { readAnnotationFile, writeAnnotationFile } from '../../../../utils/annotations/file';
import {
  type AnnotationDefinitions,
  type TransferAnnotation,
  missingAnnotationTypes,
} from '../../../../utils/annotations/definitions';
import { dataTypeDefinition, type TransferDataType } from '../../../../utils/annotations/data-types';
import { annotationTypeConflicts } from '../../../../utils/annotations/import';
import { type DataTypeOption, dataTypeOptions } from '../../../../utils/data-type-options';
import { exportFileName } from '../../../../utils/model-names';
import { type NodeDefinition } from '../../../../models/workspace-details';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { ExportService } from '../../../../services/persistence/export.service';
import { WorkspaceService, type WorkspaceContext } from '../../../../services/workspace/workspace.service';
import { TooltipDirective } from '../../../../directives/tooltip.directive';
import { ScrollOverflowDirective } from '../../../../directives/scroll-overflow.directive';
import { ScrollHintsComponent } from '../../shared/scroll-hints/scroll-hints.component';
import { SearchFieldComponent } from '../../shared/search-field/search-field.component';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { readJsonFile, takeChosenFile } from '../../../../utils/file-input';

interface TransferRow {
  readonly annotation: TransferAnnotation;
  readonly existing?: AnnotationShape;
  readonly inherited: boolean;
  readonly missing: readonly string[];
  readonly conflicts: readonly string[];
  readonly properties: string;
}

@Component({
  selector: 'nori-annotation-transfer-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    LucideSearch,
    EmptyStateComponent,
    SearchFieldComponent,
    TranslocoDirective,
    Button,
    TooltipDirective,
    List,
    ListItemTemplate,
    Message,
    Spinner,
    ScrollOverflowDirective,
    ScrollHintsComponent,
    LucideCheck,
    LucideFileOutput,
    LucideFileInput,
    LucidePlus,
    LucideRefreshCw,
    LucideTriangleExclamationPoint,
    LucideTags,
    LucideListChecks,
    LucideListX,
  ],
  templateUrl: './annotation-transfer.dialog.html',
  styleUrl: './annotation-transfer.dialog.scss',
})
export class AnnotationTransferDialog {
  protected readonly dialogs: DialogService = inject(DialogService);
  private readonly element: ElementRef<HTMLElement> = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector: Injector = inject(Injector);
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  protected readonly activeType: WritableSignal<string | null> = signal(null);
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly exporter: ExportService = inject(ExportService);
  private readonly context: WorkspaceContext | null = this.workspace.context();
  private readRequest: number = 0;
  public readonly nodeId: InputSignal<string> = input.required();
  public readonly mode: InputSignal<'import' | 'export'> = input.required();
  protected readonly dragging: WritableSignal<boolean> = signal(false);
  protected readonly search: WritableSignal<string> = signal('');
  protected readonly file: WritableSignal<AnnotationDefinitions | null> = signal(null);
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly completed: WritableSignal<ReadonlySet<string>> = signal(new Set());
  private readonly localShapes: Signal<readonly AnnotationShape[]> = computed((): readonly AnnotationShape[] => {
    const model: Model | null = this.workspace.store.currentModel();

    return model && RamenModelFormat.isDocument(model)
      ? model.annotations.filter((shape: AnnotationShape): boolean => shape.annotationId === this.nodeId())
      : [];
  });
  private readonly exportShapes: Signal<readonly AnnotationShape[]> = computed((): readonly AnnotationShape[] => {
    const node: NodeDefinition['node'] | null = this.workspace.queries.currentNode();
    const modelId: string | undefined = this.workspace.queries.nodeOwner()?.gmodel.id;
    const owners: readonly NodeDefinition[] =
      node && modelId ? [{ modelId, node }, ...this.workspace.queries.currentNodeChain()] : [];
    const shapes: Map<string, AnnotationShape> = new Map();

    for (const owner of owners) {
      const model: Model | undefined = this.workspace.store.models().find((item: Model): boolean => item.id === owner.modelId);

      if (!model || !RamenModelFormat.isDocument(model)) continue;

      for (const shape of model.annotations)
        if (shape.annotationId === owner.node.id && !shapes.has(shape.type)) shapes.set(shape.type, shape);
    }

    return [...shapes.values()].sort((left: AnnotationShape, right: AnnotationShape): number =>
      this.compareNames(left.type, right.type),
    );
  });
  protected readonly selected: WritableSignal<ReadonlySet<string>> = linkedSignal({
    source: (): { mode: 'import' | 'export'; file: AnnotationDefinitions | null; shapes: readonly AnnotationShape[] } => ({
      mode: this.mode(),
      file: this.file(),
      shapes: this.mode() === 'export' ? this.exportShapes() : [],
    }),
    computation: (source: {
      mode: 'import' | 'export';
      file: AnnotationDefinitions | null;
      shapes: readonly AnnotationShape[];
    }): ReadonlySet<string> =>
      new Set(
        source.mode === 'export'
          ? source.shapes.map((shape: AnnotationShape): string => shape.type)
          : untracked((): readonly string[] => this.initialImportSelection(source.file)),
      ),
  });
  private readonly types: Signal<readonly DataTypeOption[]> = computed((): readonly DataTypeOption[] =>
    dataTypeOptions(
      this.workspace.queries.dataTypeSuggestions(),
      (id: string): string => this.workspace.store.models().find((model: Model): boolean => model.id === id)?.name ?? id,
      this.translations.translate('editor.dataTypes.builtins'),
    ),
  );
  private readonly importTypes: Signal<readonly DataTypeOption[]> = computed((): readonly DataTypeOption[] => [
    ...this.types(),
    ...(this.file()?.dataTypes ?? [])
      .filter(
        (type: TransferDataType): boolean => !this.types().some((option: DataTypeOption): boolean => option.label === type.name),
      )
      .map((type: TransferDataType): DataTypeOption => ({ label: type.name, value: type.name })),
  ]);
  protected readonly rows: Signal<readonly TransferRow[]> = computed((): readonly TransferRow[] => {
    const annotations: readonly TransferAnnotation[] =
      this.mode() === 'import' ? (this.file()?.annotations ?? []) : this.previewAnnotations();
    const inherited: ReadonlySet<string> = this.inheritedTypes();

    return annotations
      .map((annotation: TransferAnnotation): TransferRow => ({
        annotation,
        existing: this.localShapes().find((shape: AnnotationShape): boolean => shape.type === annotation.type),
        inherited: inherited.has(annotation.type),
        missing: missingAnnotationTypes(annotation, this.importTypes()),
        conflicts: this.typeConflicts(annotation),
        properties: annotation.properties
          .map((property: TransferAnnotation['properties'][number]): string => property.name)
          .join(', '),
      }))
      .sort((left: TransferRow, right: TransferRow): number => this.compareNames(left.annotation.type, right.annotation.type));
  });

  protected readonly filteredRows: Signal<readonly TransferRow[]> = computed((): readonly TransferRow[] => {
    const query: string = this.activeType() ? '' : this.search().trim().toLocaleLowerCase();

    return this.rows().filter((row: TransferRow): boolean =>
      `${row.annotation.type} ${row.properties}`.toLocaleLowerCase().includes(query),
    );
  });

  protected readonly hasReplacements: Signal<boolean> = computed((): boolean =>
    this.rows().some((row: TransferRow): boolean => this.selected().has(row.annotation.type) && !!row.existing),
  );

  protected readonly bulkClears: Signal<boolean> = computed((): boolean => this.selected().size > 0);

  private initialImportSelection(file: AnnotationDefinitions | null): readonly string[] {
    return (file?.annotations ?? [])
      .filter(
        (annotation: TransferAnnotation): boolean =>
          !this.inheritedTypes().has(annotation.type) &&
          !missingAnnotationTypes(annotation, this.importTypes()).length &&
          !this.typeConflicts(annotation).length,
      )
      .map((annotation: TransferAnnotation): string => annotation.type);
  }

  private compareNames(left: string, right: string): number {
    return left.localeCompare(right, this.translations.getActiveLang(), { sensitivity: 'base', numeric: true });
  }

  private exportTypeName(reference: string): string | undefined {
    return this.workspace.queries.dataTypeSuggestions().find((type: DataTypeSuggestion): boolean => type.ref === reference)?.name;
  }

  private exportDefinition(reference: string): DataType | undefined {
    const suggestion: DataTypeSuggestion | undefined = this.workspace.queries
      .dataTypeSuggestions()
      .find((type: DataTypeSuggestion): boolean => type.ref === reference);
    const owner: Model | undefined = this.workspace.store
      .models()
      .find((model: Model): boolean => model.id === suggestion?.modelId);

    return suggestion && RamenModelFormat.isDocument(owner)
      ? dataTypeDefinition(suggestion, this.workspace.store.models())
      : undefined;
  }

  private previewAnnotations(): readonly TransferAnnotation[] {
    return this.exportShapes().map((shape: AnnotationShape): TransferAnnotation => ({
      type: shape.type,
      description: shape.description,
      properties: shape.properties.map((property: Attribute): TransferAnnotation['properties'][number] => ({
        name: property.name,
        bounds: property.bounds,
        type: this.exportTypeName(property.typeId) ?? '',
      })),
    }));
  }

  private exportFile(shapes: readonly AnnotationShape[]): RamenFile {
    try {
      return writeAnnotationFile(
        shapes,
        (ref: string): string | undefined => this.exportTypeName(ref),
        (ref: string): DataType | undefined => this.exportDefinition(ref),
      );
    } catch {
      throw new Error(this.translations.translate('editor.shapes.transfer.exportFailed'));
    }
  }

  private typeConflicts(annotation: TransferAnnotation): readonly string[] {
    return annotationTypeConflicts(
      annotation,
      this.file()?.dataTypes ?? [],
      this.workspace.store.models(),
      this.workspace.queries.dataTypeSuggestions(),
    );
  }

  private inheritedTypes(): ReadonlySet<string> {
    return new Set(
      this.workspace.queries.currentNodeChain().flatMap((owner: NodeDefinition): string[] => {
        const model: Model | undefined = this.workspace.store.models().find((item: Model): boolean => item.id === owner.modelId);

        return model && RamenModelFormat.isDocument(model)
          ? model.annotations
              .filter((shape: AnnotationShape): boolean => shape.annotationId === owner.node.id)
              .map((shape: AnnotationShape): string => shape.type)
          : [];
      }),
    );
  }

  protected toggleAll(): void {
    if (this.dialogs.isPending()) return;

    const available: readonly TransferRow[] = this.rows().filter(
      (row: TransferRow): boolean =>
        this.mode() === 'export' ||
        (!row.inherited && !row.missing.length && !row.conflicts.length && !this.completed().has(row.annotation.type)),
    );
    const allSelected: boolean = this.bulkClears();

    this.selected.set(
      allSelected ? new Set<string>() : new Set(available.map((row: TransferRow): string => row.annotation.type)),
    );
  }

  protected toggle(type: string): void {
    if (this.dialogs.isPending()) return;

    this.selected.update((selected: ReadonlySet<string>): ReadonlySet<string> => {
      const next: Set<string> = new Set(selected);

      if (next.has(type)) next.delete(type);
      else next.add(type);

      return next;
    });
  }

  protected drag(event: DragEvent, active: boolean): void {
    event.preventDefault();
    event.stopPropagation();

    if (
      !active &&
      event.currentTarget instanceof HTMLElement &&
      event.relatedTarget instanceof Node &&
      event.currentTarget.contains(event.relatedTarget)
    )
      return;

    this.dragging.set(active && !this.dialogs.isPending());
  }

  protected async drop(event: DragEvent): Promise<void> {
    event.preventDefault();
    event.stopPropagation();
    this.dragging.set(false);

    if (!this.dialogs.isPending()) await this.readFile(event.dataTransfer?.files[0]);
  }

  protected async read(event: Event): Promise<void> {
    if (!(event.target instanceof HTMLInputElement)) return;

    await this.readFile(takeChosenFile(event.target));
  }

  private async readFile(file: File | undefined): Promise<void> {
    if (!file || this.dialogs.isPending()) return;

    const request: number = ++this.readRequest;

    this.error.set(null);
    this.search.set('');
    this.file.set(null);
    this.completed.set(new Set());

    try {
      const parsed: unknown = await readJsonFile(file);

      if (request === this.readRequest && this.isCurrent()) this.file.set(readAnnotationFile(parsed));
    } catch {
      if (request === this.readRequest && this.isCurrent()) this.error.set('editor.shapes.transfer.invalidFile');
    }
  }

  protected async importSelected(): Promise<void> {
    if (!this.isCurrent() || !this.selected().size || this.dialogs.isPending()) return;

    const rows: readonly TransferRow[] = this.rows().filter(
      (row: TransferRow): boolean =>
        this.selected().has(row.annotation.type) &&
        !row.inherited &&
        !row.missing.length &&
        !row.conflicts.length &&
        !this.completed().has(row.annotation.type),
    );

    if (!rows.length) return;

    const saved: boolean = await this.dialogs.run(
      async (): Promise<void> => {
        for (const row of rows) {
          await this.add(row);
          this.completed.update((types: ReadonlySet<string>): ReadonlySet<string> => new Set([...types, row.annotation.type]));
          this.selected.update(
            (types: ReadonlySet<string>): ReadonlySet<string> =>
              new Set([...types].filter((type: string): boolean => type !== row.annotation.type)),
          );
        }
      },
      { closeOnSuccess: false },
    );

    this.activeType.set(null);

    if (saved && this.isCurrent()) await this.dialogs.closeAndWait();
  }

  private async add(row: TransferRow): Promise<void> {
    this.activeType.set(row.annotation.type);
    await this.revealActive();
    await this.workspace.actions.importAnnotationDefinition(this.nodeId(), row.annotation, this.file()?.dataTypes ?? []);
  }

  private revealActive(): Promise<void> {
    return new Promise((resolve: (value: void | PromiseLike<void>) => void): void => {
      const render: ReturnType<typeof afterNextRender> = afterNextRender(
        (): void => {
          const entries: NodeListOf<HTMLElement> = this.element.nativeElement.querySelectorAll('[data-annotation-source]');

          for (const entry of entries)
            if (entry.dataset['annotationSource'] === this.activeType())
              entry.scrollIntoView({ block: 'nearest', behavior: 'instant' });

          unregister();
          resolve();
        },
        { injector: this.injector },
      );
      const unregister: () => void = this.destroyRef.onDestroy((): void => {
        render.destroy();
        resolve();
      });
    });
  }

  protected async exportSelected(): Promise<void> {
    if (!this.isCurrent() || !this.selected().size || this.dialogs.isPending()) return;

    const shapes: readonly AnnotationShape[] = this.exportShapes().filter((shape: AnnotationShape): boolean =>
      this.selected().has(shape.type),
    );
    const name: string = this.workspace.store.currentModel()?.name ?? 'annotations';

    const result: { exported: boolean } = { exported: false };
    const completed: boolean = await this.dialogs.run(
      async (): Promise<void> => {
        result.exported = await this.exporter.exportJSON(this.exportFile(shapes), exportFileName(`${name}-annotations`, 'json'));
      },
      { closeOnSuccess: false },
    );

    if (completed && result.exported && this.isCurrent()) await this.dialogs.closeAndWait();
  }

  private isCurrent(): boolean {
    return !!this.context && this.workspace.isCurrent(this.context) && this.workspace.store.currentNodeId() === this.nodeId();
  }
}
