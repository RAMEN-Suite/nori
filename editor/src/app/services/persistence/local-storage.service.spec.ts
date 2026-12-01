import { TestBed } from '@angular/core/testing';

import { TranslocoService } from '@jsverse/transloco';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { ApplicationState } from '../../states/application.state';
import { ShortcutService } from '../interaction/shortcut.service';
import { LocalStorageService } from './local-storage.service';

const values: Map<string, string> = new Map();
const setItem: ReturnType<typeof vi.fn<(key: string, value: string) => void>> = vi.fn();

beforeEach((): void => {
  values.clear();
  setItem.mockReset().mockImplementation((key: string, value: string): void => {
    values.set(key, value);
  });
  vi.stubGlobal('localStorage', {
    getItem: (key: string): string | null => values.get(key) ?? null,
    setItem,
  });
});

afterEach((): void => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("copies legacy preferences once without deleting or overwriting another application's legacy key", (): void => {
  values.set('application', JSON.stringify({ theme: 'dark', language: 'de' }));
  const storage: LocalStorageService = TestBed.inject(LocalStorageService);

  expect(storage.get('nori.application', 'application')).toEqual({ theme: 'dark', language: 'de' });
  expect(JSON.parse(values.get('nori.application') ?? 'null')).toEqual({ theme: 'dark', language: 'de' });
  expect(values.get('application')).toBe(JSON.stringify({ theme: 'dark', language: 'de' }));

  values.set('application', JSON.stringify({ theme: 'light', language: 'fr' }));

  expect(storage.get('nori.application', 'application')).toEqual({ theme: 'dark', language: 'de' });
});

it('prefers the namespaced value and writes only the requested key', (): void => {
  values.set('application', JSON.stringify({ theme: 'dark' }));
  values.set('nori.application', JSON.stringify({ theme: 'light' }));
  const storage: LocalStorageService = TestBed.inject(LocalStorageService);

  expect(storage.get('nori.application', 'application')).toEqual({ theme: 'light' });
  storage.set('nori.application', { theme: 'github-dark' });

  expect(JSON.parse(values.get('nori.application') ?? 'null')).toEqual({ theme: 'github-dark' });
  expect(JSON.parse(values.get('application') ?? 'null')).toEqual({ theme: 'dark' });
});

it('migrates custom shortcut bindings independently of application preferences', (): void => {
  values.set('shortcuts', JSON.stringify({ fullGraph: 'shift+g' }));
  const shortcuts: ShortcutService = TestBed.inject(ShortcutService);

  TestBed.tick();

  expect(shortcuts.binding('fullGraph')).toBe('shift+g');
  expect(values.get('nori.shortcuts')).toBe(values.get('shortcuts'));
  expect(values.has('nori.application')).toBe(false);
});

it('keeps restored preferences when copying them fails', (): void => {
  values.set('application', JSON.stringify({ language: 'it' }));
  setItem.mockImplementation((): never => {
    throw new Error('Storage quota reached');
  });
  const warning: ReturnType<typeof vi.spyOn> = vi.spyOn(console, 'warn').mockImplementation((): void => undefined);
  const storage: LocalStorageService = TestBed.inject(LocalStorageService);

  expect(storage.get('nori.application', 'application')).toEqual({ language: 'it' });
  expect(values.has('nori.application')).toBe(false);
  expect(warning).toHaveBeenCalled();
});

it('does not replace corrupt namespaced data with stale legacy preferences', (): void => {
  values.set('nori.application', '{broken');
  values.set('application', JSON.stringify({ theme: 'dark' }));
  vi.spyOn(console, 'warn').mockImplementation((): void => undefined);
  const storage: LocalStorageService = TestBed.inject(LocalStorageService);

  expect(storage.get('nori.application', 'application')).toBeNull();
  expect(setItem).not.toHaveBeenCalled();
});

it('restores application preferences from the legacy key and saves changes only to the namespaced key', (): void => {
  const legacy: string = JSON.stringify({ theme: 'dark', language: 'de', animations: false });

  values.set('application', legacy);
  vi.stubGlobal('matchMedia', (query: string): MediaQueryList =>
    Object.assign(new EventTarget(), {
      matches: false,
      media: query,
      onchange: null,
      addListener: (): void => undefined,
      removeListener: (): void => undefined,
    }),
  );
  TestBed.configureTestingModule({
    providers: [{ provide: TranslocoService, useValue: { setActiveLang: (): void => undefined } }],
  });
  const state: ApplicationState = TestBed.inject(ApplicationState);

  TestBed.tick();

  expect(state.state().theme).toBe('dark');
  expect(state.language()).toBe('de');
  expect(values.has('nori.application')).toBe(true);

  state.setLanguage('fr');
  TestBed.tick();

  expect(JSON.parse(values.get('nori.application') ?? 'null')).toMatchObject({ language: 'fr' });
  expect(values.get('application')).toBe(legacy);
});
