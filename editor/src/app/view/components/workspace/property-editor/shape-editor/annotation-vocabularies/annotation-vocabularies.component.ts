import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  DestroyRef,
  inject,
  input,
  signal,
  linkedSignal,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucidePlus, LucideCheck, LucideTags, LucideSearch } from '@lucide/angular';
import { Button, Input, List, ListItemTemplate, Message } from '@sushi-kit/angular';
import { RamenModelFormat, type AnnotationShape } from '@ramen-suite/core/ramen';
import { type Model } from '@ramen-suite/core/model';
import { annotationPresetInput } from './annotation-preset-input';
import { SettingsLayoutComponent, SettingsTabDirective } from '../../../../shared/settings-layout/settings-layout.component';
import { SettingsPageComponent } from '../../../../shared/settings-layout/settings-page.component';
import { SettingsHeadingDirective } from '../../../../shared/settings-layout/settings-heading.directive';
import { WorkspaceService } from '../../../../../../services/workspace/workspace.service';
import { localizedText, type LocalizedText } from './annotation-vocabularies';
import {
  canonicalAnnotationType,
  loadCategorizedVocabularies,
  type CategorizedAnnotation,
  type VocabularyCategory,
} from './vocabulary-categories';
import { VOCABULARY_CATEGORIES } from './vocabulary-category-definitions';

interface AvailableShape {
  readonly shape: AnnotationShape;
  readonly editable: boolean;
}

/** Picker for annotation templates from the curated vocabularies. */
@Component({
  selector: 'nori-annotation-vocabularies',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    TranslocoDirective,
    FormsModule,
    Input,
    Button,
    List,
    ListItemTemplate,
    Message,
    LucidePlus,
    LucideCheck,
    LucideTags,
    LucideSearch,
    SettingsLayoutComponent,
    SettingsTabDirective,
    SettingsPageComponent,
    SettingsHeadingDirective,
  ],
  templateUrl: './annotation-vocabularies.component.html',
  styleUrl: './annotation-vocabularies.component.scss',
})
export class AnnotationVocabulariesComponent {
  public readonly existingTypes: InputSignal<readonly string[]> = input<readonly string[]>([]);
  public readonly nodeId: InputSignal<string> = input.required<string>();
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly language: Signal<string> = toSignal(this.translations.langChanges$, {
    initialValue: this.translations.getActiveLang(),
  });
  private readonly destroyRef: DestroyRef = inject(DestroyRef);
  protected readonly categories: typeof VOCABULARY_CATEGORIES = VOCABULARY_CATEGORIES;
  public readonly initialCategory: InputSignal<VocabularyCategory> = input<VocabularyCategory>('structure');
  protected readonly selectedCategory: WritableSignal<string> = linkedSignal(() => this.initialCategory());
  protected readonly annotations: WritableSignal<readonly CategorizedAnnotation[]> = signal([]);
  protected readonly search: WritableSignal<string> = signal('');
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly pending: WritableSignal<boolean> = signal(false);
  protected readonly loading: WritableSignal<boolean> = signal(true);
  protected readonly filtered: Signal<readonly CategorizedAnnotation[]> = computed(() => {
    const query: string = this.search().trim().toLocaleLowerCase();
    return this.annotations().filter(
      (entry) =>
        entry.category === this.selectedCategory() &&
        (!query ||
          [entry.type, entry.sourceType, ...entry.sources.map((source) => source.term), this.describe(entry.descriptions)].some(
            (value) => value.toLocaleLowerCase().includes(query),
          )),
    );
  });

  private readonly availableShapes: Signal<readonly AvailableShape[]> = computed(() => {
    const models: readonly Model[] = this.workspace.store.models();
    const currentModelId: string | undefined = this.workspace.store.currentModel()?.id;
    return this.workspace.store
      .getDraft()
      .suggestAnnotationShapes(this.nodeId())
      .flatMap((suggestion) => {
        const model: Model | undefined = models.find((item) => item.id === suggestion.modelId);
        const shape: AnnotationShape | undefined =
          model && RamenModelFormat.isDocument(model)
            ? model.annotations.find((item) => item.id === suggestion.annotationId)
            : undefined;
        return shape ? [{ shape, editable: model?.id === currentModelId && this.workspace.queries.isEditable() }] : [];
      });
  });

  public constructor() {
    effect((): void => {
      this.selectedCategory();
      this.search.set('');
    });
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const annotations: readonly CategorizedAnnotation[] = await loadCategorizedVocabularies();
      if (!this.destroyRef.destroyed) this.annotations.set(annotations);
    } catch {
      if (!this.destroyRef.destroyed) this.error.set(this.translations.translate('editor.shapes.vocabularies.loadError'));
    } finally {
      if (!this.destroyRef.destroyed) this.loading.set(false);
    }
  }

  protected describe(text: LocalizedText | undefined): string {
    return localizedText(text, this.language());
  }

  protected propertyNames(annotation: CategorizedAnnotation): string {
    return annotation.properties.map((property) => property.name).join(', ');
  }

  protected hasType(type: string): boolean {
    return this.availableShapes().some((entry) => canonicalAnnotationType(entry.shape.type) === canonicalAnnotationType(type));
  }

  protected isInherited(type: string): boolean {
    return this.availableShapes().some(
      (entry) => canonicalAnnotationType(entry.shape.type) === canonicalAnnotationType(type) && !entry.editable,
    );
  }

  protected isShared(name: string): boolean {
    return (
      this.workspace.queries.currentNode()?.attributes.some((attribute) => attribute.name === name) === true ||
      [...this.workspace.queries.inheritedAttributes().values()].some((entries) =>
        entries.some((entry) => entry.attribute.name === name),
      )
    );
  }

  protected async add(annotation: CategorizedAnnotation): Promise<void> {
    if (this.pending() || this.hasType(annotation.type) || this.workspace.store.currentNodeId() !== this.nodeId()) return;
    this.error.set(null);
    this.pending.set(true);
    try {
      await this.workspace.actions.createAnnotationShapes([
        annotationPresetInput(this.nodeId(), annotation, this.language(), (name) => this.isShared(name)),
      ]);
    } catch (error: unknown) {
      this.error.set(error instanceof Error ? error.message : String(error));
    } finally {
      this.pending.set(false);
    }
  }
}
