import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom, Subject } from 'rxjs';
import { beforeEach, expect, it, vi } from 'vitest';
import { InteractionBlockedError } from '../../models/InteractionBlockedError';
import { InteractionStateService, type InteractionHandle } from './interaction-state.service';

beforeEach((): void => {
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { translate: (key: string): string => key } }],
  });
});

it('keeps a failed decision open for retry and blocks unrelated edits', async (): Promise<void> => {
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  const decision: InteractionHandle = gate.beginDecision('removal-review', 'project', '1');
  const edit: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);

  await expect(gate.mutate('project', edit)).rejects.toBeInstanceOf(InteractionBlockedError);
  await expect(gate.mutate('project', edit, 'property-edit')).rejects.toBeInstanceOf(InteractionBlockedError);
  expect(edit).not.toHaveBeenCalled();
  expect(gate.attention()?.interactionId).toBe(decision.id);
  await expect(gate.executeDecision(decision, (): Promise<void> => Promise.reject(new Error('Save failed')))).rejects.toThrow(
    'Save failed',
  );
  expect(gate.current().phase).toBe('decision');
  await expect(gate.executeDecision(decision, edit)).resolves.toBe(true);
  expect(gate.current().phase).toBe('ready');
});

it('ignores completion from a cancelled decision after a new decision starts', async (): Promise<void> => {
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  const first: InteractionHandle = gate.beginDecision('removal-review', 'first', '1');
  const operation: Subject<void> = new Subject();
  const completion: Promise<boolean> = gate.executeDecision(first, (): Promise<void> => firstValueFrom(operation));
  gate.end(first);
  const second: InteractionHandle = gate.beginDecision('removal-review', 'second', '1');
  operation.next();

  await expect(completion).resolves.toBe(false);
  expect(first.signal.aborted).toBe(true);
  expect(gate.current()).toMatchObject({ phase: 'decision', id: second.id });
});

it('allows property edits inside a data type review without ending its decision', async (): Promise<void> => {
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  const decision: InteractionHandle = gate.beginDecision('removal-review', 'project', '1', 'property-edit');
  await expect(gate.mutate('project', (): Promise<number> => Promise.resolve(42), 'property-edit')).resolves.toBe(42);
  expect(gate.current()).toMatchObject({ phase: 'decision', id: decision.id, allowedMutation: 'property-edit' });
  expect(decision.signal.aborted).toBe(false);
  const change: ReturnType<typeof vi.fn<() => Promise<void>>> = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  await expect(gate.mutate('project', change)).rejects.toBeInstanceOf(InteractionBlockedError);
  await expect(gate.mutate('other', change, 'property-edit')).rejects.toBeInstanceOf(InteractionBlockedError);
  expect(change).not.toHaveBeenCalled();
});

it('keeps property-edit failures retryable and rejects concurrent edits while saving', async (): Promise<void> => {
  const gate: InteractionStateService = TestBed.inject(InteractionStateService);
  const decision: InteractionHandle = gate.beginDecision('removal-review', 'project', '1', 'property-edit');
  const save: Subject<void> = new Subject();
  const pending: Promise<void> = gate.mutate('project', (): Promise<void> => firstValueFrom(save), 'property-edit');
  await expect(gate.mutate('project', (): Promise<void> => Promise.resolve(), 'property-edit')).rejects.toBeInstanceOf(
    InteractionBlockedError,
  );
  save.error(new Error('Save failed'));
  await expect(pending).rejects.toThrow('Save failed');
  expect(gate.current()).toMatchObject({ phase: 'decision', id: decision.id });
  expect(decision.signal.aborted).toBe(false);
  await expect(gate.executeDecision(decision, (): Promise<void> => Promise.resolve())).resolves.toBe(true);
});
