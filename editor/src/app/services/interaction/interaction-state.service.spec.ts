import { TestBed } from '@angular/core/testing';
import { firstValueFrom, Subject } from 'rxjs';

import { TranslocoService } from '@jsverse/transloco';
import { beforeEach, expect, it, vi } from 'vitest';

import { InteractionBlockedError } from '../../models/interaction-blocked-error';
import { InteractionStateService } from './interaction-state.service';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
  });
});

it('blocks concurrent saves with an explanation and releases the gate after completion', async (): Promise<void> => {
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  const save: Subject<void> = new Subject();
  const pending: Promise<void> = gate.mutate('project', (): Promise<void> => firstValueFrom(save));
  const other: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  expect(gate.current()).toEqual({ phase: 'executing', projectId: 'project' });
  await expect(gate.mutate('project', other)).rejects.toBeInstanceOf(InteractionBlockedError);
  expect((): void => gate.assertCanMutate()).toThrow('editor.operationInProgress');
  expect(other).not.toHaveBeenCalled();

  save.next();
  await pending;

  expect(gate.current()).toEqual({ phase: 'ready' });

  await gate.mutate('project', other);

  expect(other).toHaveBeenCalledOnce();
});

it('allows retry after a failed save without retaining an interaction', async (): Promise<void> => {
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);

  await expect(gate.mutate('project', (): Promise<void> => Promise.reject(new Error('Save failed')))).rejects.toThrow(
    'Save failed',
  );
  expect(gate.current()).toEqual({ phase: 'ready' });
  await expect(gate.mutate('project', (): Promise<number> => Promise.resolve(42))).resolves.toBe(42);
});
