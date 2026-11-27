import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideTransloco, TranslocoService } from '@jsverse/transloco';
import { beforeEach, expect, it, vi } from 'vitest';
import en from '../../../../../../i18n/en.json';
import { TranslationLoader } from '../../../../../../i18n/translation-loader';
import { PropertyTypeComponent } from './property-type.component';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [provideTransloco({ config: { availableLangs: ['en'], defaultLang: 'en' }, loader: TranslationLoader })],
  });
  TestBed.inject(TranslocoService).setTranslation(en, 'en');
});

async function field(disabled: boolean = false): Promise<ComponentFixture<PropertyTypeComponent>> {
  const fixture: ComponentFixture<PropertyTypeComponent> = TestBed.createComponent(PropertyTypeComponent);
  fixture.componentRef.setInput('options', [{ value: 'String', label: 'String' }]);
  fixture.componentRef.setInput('value', 'String');
  fixture.componentRef.setInput('label', 'Data type');
  fixture.componentRef.setInput('disabled', disabled);
  await fixture.whenStable();
  return fixture;
}

it('opens the current type even for a disabled inherited-property field', async (): Promise<void> => {
  const fixture: ComponentFixture<PropertyTypeComponent> = await field(true);
  const opened: ReturnType<typeof vi.fn<(reference: string) => void>> = vi.fn<(reference: string) => void>();
  fixture.componentInstance.manageDataTypes.subscribe(opened);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  expect(host.querySelector('input')?.getAttribute('aria-disabled')).toBe('true');
  host.querySelector<HTMLButtonElement>('button[aria-label="Edit data types"]')?.click();
  expect(opened).toHaveBeenCalledExactlyOnceWith('String');
});

it('forwards a backdrop-intercepted click on the book only while its own autocomplete is expanded', async (): Promise<void> => {
  const fixture: ComponentFixture<PropertyTypeComponent> = await field();
  const opened: ReturnType<typeof vi.fn<(reference: string) => void>> = vi.fn<(reference: string) => void>();
  fixture.componentInstance.manageDataTypes.subscribe(opened);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const book: HTMLButtonElement | null = host.querySelector('button[aria-label="Edit data types"]');
  const input: HTMLInputElement | null = host.querySelector('input');
  if (!book || !input) throw new Error('Data type control missing');
  vi.spyOn(book, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 10, 20, 20));
  const backdrop: HTMLDivElement = document.createElement('div');
  backdrop.className = 'cdk-overlay-transparent-backdrop';
  document.body.append(backdrop);
  try {
    const click: (clientX: number) => void = (clientX): void => {
      backdrop.dispatchEvent(new MouseEvent('pointerdown', { clientX, clientY: 20, bubbles: true }));
      backdrop.dispatchEvent(new MouseEvent('click', { clientX, clientY: 20, bubbles: true }));
    };
    click(110);
    expect(opened).not.toHaveBeenCalled();
    input.click();
    await fixture.whenStable();
    expect(input.getAttribute('aria-expanded')).toBe('true');
    click(200);
    expect(opened).not.toHaveBeenCalled();
    click(110);
    await fixture.whenStable();
    expect(opened).toHaveBeenCalledExactlyOnceWith('String');
    expect(input.getAttribute('aria-expanded')).toBe('false');
  } finally {
    backdrop.remove();
  }
});

it('shows small origin labels for equal names and selects the requested type identity', async (): Promise<void> => {
  const fixture: ComponentFixture<PropertyTypeComponent> = await field();
  fixture.componentRef.setInput('options', [
    { value: 'String', label: 'String', origin: 'Built-in types' },
    { value: 'edition:custom', label: 'String', origin: 'Edition' },
  ]);
  const selected: ReturnType<typeof vi.fn<(reference: string) => void>> = vi.fn();
  fixture.componentInstance.typeChange.subscribe(selected);
  await fixture.whenStable();
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  host.querySelector<HTMLInputElement>('input')?.click();
  await fixture.whenStable();
  const options: HTMLElement[] = [...document.querySelectorAll<HTMLElement>('[role=option]')];
  expect(options.map((option) => option.querySelector('small')?.textContent.replace(/\s/g, ''))).toEqual([
    '(Built-intypes)',
    '(Edition)',
  ]);
  expect(options[0]?.querySelector('small svg')).toBeNull();
  expect(options[1]?.querySelector('small svg')).toBeNull();
  options[1]?.click();
  await fixture.whenStable();
  expect(selected).toHaveBeenCalledExactlyOnceWith('edition:custom');
});
