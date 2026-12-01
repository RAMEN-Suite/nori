import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { FieldValidationError } from '../../../../models/field-validation-error';
import { InlineRename } from './inline-rename';

it('keeps a name error at the edited field and clears it when the user types again', async (): Promise<void> => {
  const report: ReturnType<typeof vi.fn<(error: unknown) => void>> = vi.fn();
  const rename: InlineRename<string> = TestBed.runInInjectionContext(
    () => new InlineRename(signal<string | null>(null), () => 'project', report),
  );
  rename.start('node', 'Duplicate');
  TestBed.tick();
  const finish: ReturnType<typeof vi.fn<() => void>> = vi.fn();
  await rename.save(() => Promise.reject(new FieldValidationError('name', 'Already used.')), finish);
  expect(rename.error()).toBe('Already used.');
  expect(report).not.toHaveBeenCalled();
  expect(finish).not.toHaveBeenCalled();
  rename.change('Unique');
  TestBed.tick();
  expect(rename.error()).toBeNull();
});

it('reports a storage error normally and does not mark the name as invalid', async (): Promise<void> => {
  const report: ReturnType<typeof vi.fn<(error: unknown) => void>> = vi.fn();
  const rename: InlineRename<string> = TestBed.runInInjectionContext(
    () => new InlineRename(signal<string | null>(null), () => 'project', report),
  );
  rename.start('node', 'Valid');
  TestBed.tick();
  const error: Error = new Error('Storage unavailable');
  await rename.save(() => Promise.reject(error), vi.fn());
  expect(rename.error()).toBeNull();
  expect(report).toHaveBeenCalledExactlyOnceWith(error);
});
