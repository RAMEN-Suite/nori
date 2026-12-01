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

/** Paged menu of vocabulary categories that emits the chosen category. */
@Component({
  selector: 'nori-annotation-vocabulary-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [TranslocoDirective, Button, LucideBookOpen, LucideChevronLeft, LucideChevronRight],
  host: { class: 'block h-full min-w-0 px-5.5 py-3', '[inert]': 'disabled()' },
  templateUrl: './annotation-vocabulary-categories.component.html',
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
