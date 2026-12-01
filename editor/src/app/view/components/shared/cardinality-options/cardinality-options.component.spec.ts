import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { InputNumber } from '@sushi-kit/angular';
import type { Bounds } from '@ramen-suite/core/model';
import { beforeEach, expect, it, vi } from 'vitest';
import en from '../../../../i18n/en.json';
import { TranslationLoader } from '../../../../i18n/translation-loader';
import { CardinalityOptionsComponent } from './cardinality-options.component';

const save: ReturnType<typeof vi.fn<(bounds: Bounds) => Promise<boolean>>> = vi.fn();
beforeEach((): void => {
  save.mockReset().mockResolvedValue(true);
  TestBed.configureTestingModule({
    providers: [provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader })],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});
async function create(): Promise<ComponentFixture<CardinalityOptionsComponent>> {
  const fixture: ComponentFixture<CardinalityOptionsComponent> = TestBed.createComponent(CardinalityOptionsComponent);
  fixture.componentRef.setInput('bounds', { lowerBound: 1, upperBound: 1 });
  fixture.componentRef.setInput('inputId', 'test');
  fixture.componentRef.setInput('save', save);
  await fixture.whenStable();
  return fixture;
}
it('closes after a saved preset but keeps failed changes available for retry', async (): Promise<void> => {
  const fixture: ComponentFixture<CardinalityOptionsComponent> = await create();
  const closed: () => void = vi.fn<() => void>();
  fixture.componentInstance.presetSaved.subscribe(closed);
  const presets: NodeListOf<HTMLButtonElement> = (fixture.nativeElement as HTMLElement).querySelectorAll('button[aria-pressed]');
  expect(presets).toHaveLength(4);
  expect(presets[2]?.getAttribute('aria-pressed')).toBe('true');
  save.mockResolvedValueOnce(false);
  presets[1]?.click();
  await fixture.whenStable();
  expect(save).toHaveBeenLastCalledWith({ lowerBound: 0, upperBound: 1 });
  expect(closed).not.toHaveBeenCalled();
  presets[1]?.click();
  await fixture.whenStable();
  expect(closed).toHaveBeenCalledOnce();
});
it('normalizes custom bounds and preserves edits typed while saving', async (): Promise<void> => {
  const fixture: ComponentFixture<CardinalityOptionsComponent> = await create();
  const controls: InputNumber[] = fixture.debugElement
    .queryAll(By.directive(InputNumber))
    .map((element) => element.injector.get(InputNumber));
  const [minimum, maximum] = controls;
  if (!minimum || !maximum) throw new Error('Missing bounds inputs');
  minimum.value.set(5);
  maximum.value.set(2);
  let finish: (value: boolean) => void = (): void => {
    throw new Error('Save not started');
  };
  save.mockImplementationOnce(
    () =>
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
  );
  (fixture.nativeElement as HTMLElement)
    .querySelector('input')
    ?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  expect(save).toHaveBeenCalledExactlyOnceWith({ lowerBound: 5, upperBound: 5 });
  maximum.value.set(8);
  finish(true);
  await fixture.whenStable();
  expect(maximum.value()).toBe(8);
});
