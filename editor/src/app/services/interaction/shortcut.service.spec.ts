import { TestBed } from '@angular/core/testing';

import { expect, it } from 'vitest';

import { ShortcutService } from './shortcut.service';
import { memoryStorage, type MemoryStorage } from '../../../testing/storage';

it('requires explicit reassignment and restores the resulting shortcut from storage', (): void => {
  const { provider }: MemoryStorage = memoryStorage();

  TestBed.configureTestingModule({ providers: [provider] });
  const shortcuts: ShortcutService = TestBed.inject(ShortcutService);

  expect(shortcuts.assign('settings', 'r')).toBe('refinements');
  expect(shortcuts.binding('settings')).toBe(',');
  expect(shortcuts.reassign('settings', 'r', 'refinements')).toBe(true);

  TestBed.tick();

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provider] });
  const restored: ShortcutService = TestBed.inject(ShortcutService);

  expect(restored.resolve(new KeyboardEvent('keydown', { key: 'r' }))).toBe('settings');
  expect(restored.binding('refinements')).toBe('');
});

it('provides a configurable full graph shortcut', (): void => {
  TestBed.configureTestingModule({ providers: [memoryStorage().provider] });
  const shortcuts: ShortcutService = TestBed.inject(ShortcutService);

  expect(shortcuts.resolve(new KeyboardEvent('keydown', { key: 'g' }))).toBe('fullGraph');
  expect(shortcuts.assign('fullGraph', 'shift+g')).toBeNull();
  expect(shortcuts.resolve(new KeyboardEvent('keydown', { key: 'g', shiftKey: true }))).toBe('fullGraph');
  expect(shortcuts.resolve(new KeyboardEvent('keydown', { key: 'g' }))).toBeNull();
});

it('keeps existing custom bindings when a new default uses their key', (): void => {
  TestBed.configureTestingModule({ providers: [memoryStorage({ fit: 'g' }).provider] });
  const shortcuts: ShortcutService = TestBed.inject(ShortcutService);

  expect(shortcuts.resolve(new KeyboardEvent('keydown', { key: 'g' }))).toBe('fit');
  expect(shortcuts.binding('fullGraph')).toBe('');
});
