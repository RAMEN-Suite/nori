import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, expect, it } from 'vitest';

import { provideTestConfirmation } from '../../../testing/dialogs';
import { InteractionBlockedError } from '../../models/interaction-blocked-error';
import { DialogService } from './dialog.service';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [provideTestConfirmation(), { provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
  });
});

it('explains a rejected concurrent save inside the dialog', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);

  await expect(
    dialogs.run((): Promise<void> => Promise.reject(new InteractionBlockedError('Operation in progress'))),
  ).resolves.toBe(false);
  expect(dialogs.error()).toBe('Operation in progress');
  expect(dialogs.isPending()).toBe(false);
});

it('keeps real failures visible and returns success only for a completed action', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);

  await expect(dialogs.run((): Promise<void> => Promise.reject(new Error('Save failed')))).resolves.toBe(false);
  expect(dialogs.error()).toBe('Save failed');
  await expect(dialogs.run((): Promise<void> => Promise.resolve())).resolves.toBe(true);
  expect(dialogs.error()).toBeNull();
});

it('waits for the native close event before letting navigation take focus', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);

  dialogs.open(class TestDialog {});
  const frame: ReturnType<typeof dialogs.current> = dialogs.current();

  if (!frame) throw new Error('Missing open dialog.');

  let completed: boolean = false;
  const closing: Promise<boolean> = dialogs.closeAndWait().then((closed: boolean): boolean => {
    completed = true;

    return closed;
  });

  expect(dialogs.current()).toBeNull();
  await Promise.resolve();
  expect(completed).toBe(false);

  dialogs.reportClosed(frame);

  await expect(closing).resolves.toBe(true);
  expect(completed).toBe(true);
});

it('keeps an active save open instead of waiting for a close that cannot happen', async (): Promise<void> => {
  const dialogs: DialogService = TestBed.inject(DialogService);

  dialogs.open(class TestDialog {});
  const frame: ReturnType<typeof dialogs.current> = dialogs.current();

  dialogs.isPending.set(true);

  await expect(dialogs.closeAndWait()).resolves.toBe(false);
  expect(dialogs.current()).toBe(frame);
});
