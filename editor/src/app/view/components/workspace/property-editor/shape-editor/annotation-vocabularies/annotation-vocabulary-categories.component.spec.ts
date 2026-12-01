import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { AnnotationVocabularyCategoriesComponent } from './annotation-vocabulary-categories.component';
import { type VocabularyCategory } from './vocabulary-categories';
import { VOCABULARY_CATEGORIES } from './vocabulary-category-definitions';
import { provideEnglishTranslations } from '../../../../../../../testing/translations';

it('pages through the shared menu categories in order and emits the selected category', async (): Promise<void> => {
  TestBed.configureTestingModule({
    providers: [provideEnglishTranslations()],
  });
  const fixture: ComponentFixture<AnnotationVocabularyCategoriesComponent> = TestBed.createComponent(
    AnnotationVocabularyCategoriesComponent,
  );
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const categories: () => string[] = (): string[] =>
    [...host.querySelectorAll<HTMLElement>('[data-vocabulary-category]')].map((item) => item.dataset['vocabularyCategory'] ?? '');
  const first: string[] = categories();
  const previous: HTMLButtonElement | null = host.querySelector('button[aria-label="Previous suggestions"]');
  const next: HTMLButtonElement | null = host.querySelector('button[aria-label="Next suggestions"]');
  if (!previous || !next) throw new Error('Category paging controls missing');
  expect(previous.getAttribute('aria-disabled')).toBe('true');
  next.click();
  await fixture.whenStable();
  expect([...first, ...categories()]).toEqual(VOCABULARY_CATEGORIES.map((category) => category.id));
  expect([...first, ...categories()]).toEqual([
    'structure',
    'correspondence',
    'editorial',
    'entities',
    'references',
    'language',
    'layout',
    'images',
  ]);
  const opened: VocabularyCategory[] = [];
  fixture.componentInstance.open.subscribe((category) => opened.push(category));
  host.querySelector<HTMLButtonElement>('[data-vocabulary-category="images"]')?.click();
  expect(opened).toEqual(['images']);
  previous.click();
  await fixture.whenStable();
  expect(categories()).toEqual(first);
});
