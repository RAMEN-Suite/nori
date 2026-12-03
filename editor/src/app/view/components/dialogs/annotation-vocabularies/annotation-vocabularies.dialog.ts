import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
  type InputSignal,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { TranslocoDirective, TranslocoService } from '@jsverse/transloco';
import { LucideCheck, LucidePlus, LucideSearch, LucideTags } from '@lucide/angular';
import { type Attribute, type Model } from '@ramen-suite/core/model';
import { RamenModelFormat, type AnnotationShape, type AnnotationShapeSuggestion } from '@ramen-suite/core/ramen';
import { Button, List, ListItemTemplate, Message } from '@sushi-kit/angular';

import { type InheritedAttribute } from '../../../../models/workspace-details';
import { WorkspaceService } from '../../../../services/workspace/workspace.service';
import { errorMessage } from '../../../../utils/error-message';
import { EmptyStateComponent } from '../../shared/empty-state/empty-state.component';
import { SearchFieldComponent } from '../../shared/search-field/search-field.component';
import { SettingsHeadingDirective } from '../../shared/settings-layout/settings-heading.directive';
import { SettingsLayoutComponent, SettingsSidebarDirective } from '../../shared/settings-layout/settings-layout.component';
import { SettingsPageComponent } from '../../shared/settings-layout/settings-page.component';
import { annotationPresetInput } from '../../workspace/property-editor/shape-editor/annotation-vocabularies/annotation-preset-input';
import {
  localizedText,
  type LocalizedText,
  type VocabularyCategory,
  type VocabularyProperty,
  type VocabularySource,
  type VocabularyTerm,
} from '../../workspace/property-editor/shape-editor/annotation-vocabularies/annotation-vocabularies';
import {
  VOCABULARY_CATEGORIES,
  type VocabularyCategoryDefinition,
} from '../../workspace/property-editor/shape-editor/annotation-vocabularies/vocabulary-category-definitions';
import {
  canonicalAnnotationType,
  VOCABULARY_TERMS,
} from '../../workspace/property-editor/shape-editor/annotation-vocabularies/vocabulary-terms';

interface AvailableShape {
  readonly shape: AnnotationShape;
  readonly editable: boolean;
}

@Component({
  selector: 'nori-annotation-vocabularies-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    EmptyStateComponent,
    SearchFieldComponent,
    TranslocoDirective,
    Button,
    List,
    ListItemTemplate,
    Message,
    LucidePlus,
    LucideCheck,
    LucideTags,
    LucideSearch,
    SettingsLayoutComponent,
    SettingsSidebarDirective,
    SettingsPageComponent,
    SettingsHeadingDirective,
  ],
  templateUrl: './annotation-vocabularies.dialog.html',
  styleUrl: './annotation-vocabularies.dialog.scss',
})
export class AnnotationVocabulariesDialog {
  public readonly nodeId: InputSignal<string> = input.required<string>();
  private readonly workspace: WorkspaceService = inject(WorkspaceService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly language: Signal<string> = toSignal(this.translations.langChanges$, {
    initialValue: this.translations.getActiveLang(),
  });
  protected readonly categories: typeof VOCABULARY_CATEGORIES = VOCABULARY_CATEGORIES;
  public readonly initialCategory: InputSignal<VocabularyCategory> = input<VocabularyCategory>('structure');
  protected readonly selectedCategory: WritableSignal<string> = linkedSignal((): VocabularyCategory => this.initialCategory());
  protected readonly currentCategory: Signal<VocabularyCategoryDefinition | undefined> = computed(
    (): VocabularyCategoryDefinition | undefined =>
      this.categories.find((category: VocabularyCategoryDefinition): boolean => category.id === this.selectedCategory()),
  );
  protected readonly annotations: readonly VocabularyTerm[] = VOCABULARY_TERMS;
  protected readonly search: WritableSignal<string> = signal('');
  protected readonly error: WritableSignal<string | null> = signal(null);
  protected readonly pending: WritableSignal<boolean> = signal(false);
  protected readonly filtered: Signal<readonly VocabularyTerm[]> = computed((): VocabularyTerm[] => {
    const query: string = this.search().trim().toLocaleLowerCase();

    return this.annotations.filter(
      (entry: VocabularyTerm): boolean =>
        (!query && entry.category === this.selectedCategory()) ||
        (!!query &&
          [
            entry.type,
            ...entry.sources.map((source: VocabularySource): string => source.term),
            this.describe(entry.descriptions),
            ...entry.properties.map((property: VocabularyProperty): string => property.name),
          ].some((value: string): boolean => value.toLocaleLowerCase().includes(query))),
    );
  });

  private readonly availableShapes: Signal<readonly AvailableShape[]> = computed(
    (): { shape: AnnotationShape; editable: boolean }[] => {
      const models: readonly Model[] = this.workspace.store.models();
      const currentModelId: string | undefined = this.workspace.store.currentModel()?.id;

      return this.workspace.store
        .getDraft()
        .suggestAnnotationShapes(this.nodeId())
        .flatMap((suggestion: AnnotationShapeSuggestion): { shape: AnnotationShape; editable: boolean }[] => {
          const model: Model | undefined = models.find((item: Model): boolean => item.id === suggestion.modelId);
          const shape: AnnotationShape | undefined =
            model && RamenModelFormat.isDocument(model)
              ? model.annotations.find((item: AnnotationShape): boolean => item.id === suggestion.annotationId)
              : undefined;

          return shape ? [{ shape, editable: model?.id === currentModelId && this.workspace.queries.isEditable() }] : [];
        });
    },
  );

  protected describe(text: LocalizedText | undefined): string {
    return localizedText(text, this.language());
  }

  protected propertyNames(annotation: VocabularyTerm): string {
    return annotation.properties.map((property: VocabularyProperty): string => property.name).join(', ');
  }

  protected hasType(type: string): boolean {
    return this.availableShapes().some(
      (entry: AvailableShape): boolean => canonicalAnnotationType(entry.shape.type) === canonicalAnnotationType(type),
    );
  }

  protected isInherited(type: string): boolean {
    return this.availableShapes().some(
      (entry: AvailableShape): boolean =>
        canonicalAnnotationType(entry.shape.type) === canonicalAnnotationType(type) && !entry.editable,
    );
  }

  protected isShared(name: string): boolean {
    return (
      this.workspace.queries.currentNode()?.attributes.some((attribute: Attribute): boolean => attribute.name === name) ===
        true ||
      [...this.workspace.queries.inheritedAttributes().values()].some((entries: readonly InheritedAttribute[]): boolean =>
        entries.some((entry: InheritedAttribute): boolean => entry.attribute.name === name),
      )
    );
  }

  protected async add(annotation: VocabularyTerm): Promise<void> {
    if (this.pending() || this.hasType(annotation.type) || this.workspace.store.currentNodeId() !== this.nodeId()) return;

    this.error.set(null);
    this.pending.set(true);

    try {
      await this.workspace.actions.createAnnotationShapes([
        annotationPresetInput(this.nodeId(), annotation, this.language(), (name: string): boolean => this.isShared(name)),
      ]);
    } catch (error: unknown) {
      this.error.set(errorMessage(error, this.translations));
    } finally {
      this.pending.set(false);
    }
  }
}
