import { TestBed, type ComponentFixture } from '@angular/core/testing';

import { afterEach, expect, it, vi } from 'vitest';

import { deferred, type Deferred } from '../../../../../testing/deferred';
import { fixtureHost, requireElement, stubResizeObserver } from '../../../../../testing/dom';
import { provideEnglishTranslations } from '../../../../../testing/translations';
import { CONFIRMATION_DIALOG, DialogService, type OpenDialog } from '../../../../services/interaction/dialog.service';
import { RemovalReviewService } from '../../../../services/workspace/workflows/removal-review.service';
import { ConfirmationDialog, type ConfirmationOptions } from './confirmation.dialog';

interface ConfirmationFixture {
  readonly dialogs: DialogService;
  readonly fixture: ComponentFixture<ConfirmationDialog>;
  readonly frame: OpenDialog;
  readonly result: Promise<boolean>;
  readonly state: { completed: boolean };
}

afterEach((): void => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function confirmation(action: () => Promise<void>): Promise<ConfirmationFixture> {
  stubResizeObserver();
  TestBed.configureTestingModule({
    providers: [
      { provide: CONFIRMATION_DIALOG, useValue: ConfirmationDialog },
      provideEnglishTranslations(),
      { provide: RemovalReviewService, useValue: {} },
    ],
  });
  const dialogs: DialogService = TestBed.inject(DialogService);
  const options: ConfirmationOptions = {
    title: 'Remove annotation?',
    message: { key: 'editor.shapes.remove.shape', params: { name: 'comment' } },
    buttons: [[{ label: 'Cancel' }, { label: 'Remove', severity: 'error', click: action }]],
  };
  const state: { completed: boolean } = { completed: false };
  const result: Promise<boolean> = dialogs.confirmAndWait(options).then((value: boolean): boolean => {
    state.completed = true;

    return value;
  });
  const frame: OpenDialog | null = dialogs.current();

  if (!frame) throw new Error('Missing confirmation.');

  const fixture: ComponentFixture<ConfirmationDialog> = TestBed.createComponent(ConfirmationDialog);

  fixture.componentRef.setInput('options', frame.inputs['options']);
  await fixture.whenStable();

  return { dialogs, fixture, frame, result, state };
}

it('emphasises the affected name and keeps confirmation pending until its action and native close finish', async (): Promise<void> => {
  const deletion: Deferred<undefined> = deferred<undefined>();
  const remove: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockReturnValue(deletion.promise);
  const { dialogs, fixture, frame, result, state }: ConfirmationFixture = await confirmation(remove);
  const host: HTMLElement = fixtureHost(fixture);

  expect(requireElement(host, 'strong', HTMLElement).textContent).toBe('comment');
  const buttons: NodeListOf<HTMLButtonElement> = host.querySelectorAll('button');

  buttons[buttons.length - 1]?.click();
  await vi.waitFor((): void => {
    fixture.detectChanges();
    expect(remove).toHaveBeenCalledOnce();
  });

  expect(dialogs.isPending()).toBe(true);
  expect(host.querySelector('button[aria-busy=true]')).not.toBeNull();
  expect(host.querySelector('button[aria-disabled=true]')).not.toBeNull();
  expect(state.completed).toBe(false);
  deletion.resolve(undefined);
  await vi.waitFor((): void => expect(dialogs.current()).toBeNull());

  expect(state.completed).toBe(false);
  dialogs.reportClosed(frame);

  await expect(result).resolves.toBe(true);
});

it('resolves cancellation without running the destructive action', async (): Promise<void> => {
  const remove: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const { dialogs, fixture, frame, result }: ConfirmationFixture = await confirmation(remove);

  requireElement(fixtureHost(fixture), 'button', HTMLButtonElement).click();
  dialogs.reportClosed(frame);

  await expect(result).resolves.toBe(false);
  expect(remove).not.toHaveBeenCalled();
});

it('paints loading feedback before starting work and blocks repeated confirmation', async (): Promise<void> => {
  const action: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  const { dialogs, fixture, frame, result }: ConfirmationFixture = await confirmation(action);
  const host: HTMLElement = fixtureHost(fixture);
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

  expect(action).toHaveBeenCalledExactlyOnceWith();
  expect(dialogs.isPending()).toBe(false);
  expect(confirm.hasAttribute('aria-busy')).toBe(false);
  dialogs.reportClosed(frame);

  await expect(result).resolves.toBe(true);
});
