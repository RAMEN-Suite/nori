import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, expect, it } from 'vitest';

import { InteractionBlockedError } from '../../models/interaction-blocked-error';
import { DialogService } from './dialog.service';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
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
