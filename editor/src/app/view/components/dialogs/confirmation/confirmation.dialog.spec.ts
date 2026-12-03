import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { afterEach, expect, it, vi } from 'vitest';

import { stubResizeObserver } from '../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../testing/translations';
import { DialogService } from '../../../../services/interaction/dialog.service';
import { RemovalReviewService } from '../../../../services/workspace/workflows/removal-review.service';
import { ConfirmationDialog, type ConfirmationOptions } from './confirmation.dialog';

afterEach((): void => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function create(action: () => Promise<void>): Promise<ComponentFixture<ConfirmationDialog>> {
  stubResizeObserver();
  TestBed.configureTestingModule({
    providers: [provideEnglishTranslations(), { provide: RemovalReviewService, useValue: {} }],
  });
  const fixture: ComponentFixture<ConfirmationDialog> = TestBed.createComponent(ConfirmationDialog);
  const options: ConfirmationOptions = {
    title: 'Delete annotations?',
    message: 'Delete the selected annotations.',
    buttons: [[{ label: 'Cancel' }, { label: 'Delete annotations', severity: 'error', click: action }]],
  };

  fixture.componentRef.setInput('options', options);
  await fixture.whenStable();

  return fixture;
}

it('renders the Sushi loading state before starting work and blocks repeated confirmation', async (): Promise<void> => {
  const action: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const fixture: ComponentFixture<ConfirmationDialog> = await create(action);
  const host: HTMLElement = fixture.nativeElement as HTMLElement;
  const buttons: NodeListOf<HTMLButtonElement> = host.querySelectorAll('footer button');
  const confirm: HTMLButtonElement | undefined = buttons[1];
  const frames: FrameRequestCallback[] = [];

  if (!confirm) throw new Error('Missing confirmation button.');

  vi.useFakeTimers();
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback): number => frames.push(callback));
  confirm.click();
  fixture.detectChanges();

  expect(confirm.getAttribute('aria-busy')).toBe('true');
  expect(confirm.querySelector('[suiSpinner]')).not.toBeNull();
  expect(buttons[0]?.getAttribute('aria-disabled')).toBe('true');
  expect(action).not.toHaveBeenCalled();
  confirm.click();
  frames.forEach((frame: FrameRequestCallback): void => frame(0));
  await Promise.resolve();

  expect(action).not.toHaveBeenCalled();
  await vi.runAllTimersAsync();
  fixture.detectChanges();

  expect(action).toHaveBeenCalledTimes(1);
  expect(TestBed.inject(DialogService).isPending()).toBe(false);
  expect(confirm.hasAttribute('aria-busy')).toBe(false);
});
