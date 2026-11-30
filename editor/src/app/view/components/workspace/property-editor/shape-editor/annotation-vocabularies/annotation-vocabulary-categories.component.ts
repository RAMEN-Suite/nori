import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
  signal,
  type InputSignal,
  type OutputEmitterRef,
  type Signal,
  type WritableSignal,
} from '@angular/core';
import { TranslocoDirective } from '@jsverse/transloco';
import { LucideBookOpen, LucideChevronLeft, LucideChevronRight } from '@lucide/angular';
import { Button } from '@sushi-kit/angular';
import { type VocabularyCategory } from './vocabulary-categories';
import { VOCABULARY_CATEGORIES, type VocabularyCategoryDefinition } from './vocabulary-category-definitions';

@Component({
  selector: 'nori-annotation-vocabulary-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, Button, LucideBookOpen, LucideChevronLeft, LucideChevronRight],
  host: { class: 'block h-full min-w-0 px-5.5 py-3', '[inert]': 'disabled()' },
  template: `
    <section *transloco="let t" class="flex h-full min-w-0 flex-col gap-2" [attr.aria-label]="t('editor.annotationDictionaries')">
      <h2 class="text-base-content/60 flex items-center gap-2 text-sm font-medium">
        <svg lucideBookOpen class="size-4 shrink-0" aria-hidden="true"></svg>{{ t('editor.annotationDictionaries') }}
      </h2>
      <div class="flex min-h-0 min-w-0 flex-1 items-center gap-2">
        <button
          suiButton
          type="button"
          size="xs"
          severity="neutral"
          variant="text"
          shape="circle"
          [disabled]="page() === 0"
          [attr.aria-label]="t('editor.propertySuggestions.previous')"
          (click)="page.set(page() - 1)"
        >
          <svg lucideChevronLeft class="size-4" aria-hidden="true"></svg>
        </button>
        <div class="grid h-14 min-w-0 flex-1 grid-cols-4 gap-2">
          @for (category of visible(); track category.id) {
            <button
              suiButton
              type="button"
              size="sm"
              severity="neutral"
              variant="soft"
              class="h-14 w-full min-w-0 justify-start gap-2.5 overflow-hidden px-4 py-2 text-left"
              [attr.data-vocabulary-category]="category.id"
              (click)="open.emit(category.id)"
            >
              <span
                class="text-base-content/60 size-4 shrink-0 bg-current"
                aria-hidden="true"
                [style.mask]="category.mask + ' center / contain no-repeat'"
              ></span>
              <span class="flex min-w-0 flex-col gap-0.5">
                <span class="truncate text-xs font-medium">{{ t('editor.shapes.vocabularies.categories.' + category.id) }}</span>
                <span class="text-base-content/60 truncate text-[0.625rem] font-normal">{{
                  t('editor.shapes.vocabularies.categoryHints.' + category.id)
                }}</span>
              </span>
            </button>
          }
        </div>
        <button
          suiButton
          type="button"
          size="xs"
          severity="neutral"
          variant="text"
          shape="circle"
          [disabled]="page() >= lastPage"
          [attr.aria-label]="t('editor.propertySuggestions.next')"
          (click)="page.set(page() + 1)"
        >
          <svg lucideChevronRight class="size-4" aria-hidden="true"></svg>
        </button>
      </div>
    </section>
  `,
})
export class AnnotationVocabularyCategoriesComponent {
  public readonly disabled: InputSignal<boolean> = input(false);
  public readonly open: OutputEmitterRef<VocabularyCategory> = output();
  protected readonly page: WritableSignal<number> = signal(0);
  protected readonly lastPage: number = Math.ceil(VOCABULARY_CATEGORIES.length / 4) - 1;
  protected readonly visible: Signal<readonly VocabularyCategoryDefinition[]> = computed(() =>
    VOCABULARY_CATEGORIES.slice(this.page() * 4, (this.page() + 1) * 4),
  );
}
