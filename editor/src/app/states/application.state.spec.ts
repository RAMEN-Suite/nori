import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { APP_THEME } from '../models/Appearance';
import { LocalStorageService } from '../services/persistence/local-storage.service';
import { ApplicationState } from './application.state';

let stored: unknown;
let dark: EventTarget;

function restore(): ApplicationState {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: LocalStorageService,
        useValue: {
          get: (): unknown => stored,
          set: (_key: string, value: unknown): void => {
            stored = value;
          },
        },
      },
      { provide: TranslocoService, useValue: { setActiveLang: (): void => undefined } },
    ],
  });
  return TestBed.inject(ApplicationState);
}

function systemDark(matches: boolean): void {
  const event: Event = new Event('change');
  Object.defineProperty(event, 'matches', { value: matches });
  dark.dispatchEvent(event);
}

beforeEach((): void => {
  stored = null;
  dark = new EventTarget();
  vi.stubGlobal('matchMedia', (query: string): MediaQueryList =>
    Object.assign(query.includes('color-scheme') ? dark : new EventTarget(), {
      matches: false,
      media: query,
      onchange: null,
      addListener: (): void => undefined,
      removeListener: (): void => undefined,
    }),
  );
});
afterEach((): void => {
  TestBed.resetTestingModule();
  vi.unstubAllGlobals();
});

it('follows system changes using the preferred light and dark themes', (): void => {
  const state: ApplicationState = restore();
  expect(state.theme().id).toBe(APP_THEME.LIGHT);
  state.setDefaultTheme('light', APP_THEME.LATTE);
  state.setDefaultTheme('dark', APP_THEME.GITHUB_DARK);
  expect(state.state().theme).toBe(APP_THEME.SYSTEM);
  expect(state.theme().id).toBe(APP_THEME.LATTE);
  systemDark(true);
  expect(state.theme().id).toBe(APP_THEME.GITHUB_DARK);
  systemDark(false);
  expect(state.theme().id).toBe(APP_THEME.LATTE);
});

it('keeps a fixed theme when the system changes and remembers it across mode switches', (): void => {
  const state: ApplicationState = restore();
  state.setTheme(APP_THEME.GITHUB_LIGHT);
  systemDark(true);
  expect(state.theme().id).toBe(APP_THEME.GITHUB_LIGHT);
  state.setThemeMode('system');
  expect(state.theme().id).toBe(APP_THEME.DARK);
  state.setThemeMode('custom');
  expect(state.theme().id).toBe(APP_THEME.GITHUB_LIGHT);
});

it('persists both defaults and the fixed selection across restarts', (): void => {
  const state: ApplicationState = restore();
  state.setDefaultTheme('light', APP_THEME.GITHUB_LIGHT);
  state.setDefaultTheme('dark', APP_THEME.GITHUB_DARK);
  state.setTheme(APP_THEME.CATPPUCCIN);
  state.setThemeMode('system');
  TestBed.tick();
  TestBed.resetTestingModule();
  const restored: ApplicationState = restore();
  expect(restored.theme().id).toBe(APP_THEME.GITHUB_LIGHT);
  systemDark(true);
  expect(restored.theme().id).toBe(APP_THEME.GITHUB_DARK);
  restored.setThemeMode('custom');
  expect(restored.theme().id).toBe(APP_THEME.CATPPUCCIN);
});

it('migrates existing theme settings without changing the selected appearance', (): void => {
  stored = { theme: 'catppuccin', language: 'de', animations: false };
  const state: ApplicationState = restore();
  expect(state.theme().id).toBe(APP_THEME.CATPPUCCIN);
  expect(state.language()).toBe('de');
  expect(state.state().animations).toBe(false);
  expect(state.state().lightTheme).toBe(APP_THEME.LIGHT);
  state.setThemeMode('system');
  state.setThemeMode('custom');
  expect(state.theme().id).toBe(APP_THEME.CATPPUCCIN);
});

it('rejects defaults of the wrong colour scheme and repairs invalid stored preferences', (): void => {
  stored = { theme: 'missing', lightTheme: 'dracula', darkTheme: 'latte', customTheme: 'system' };
  const state: ApplicationState = restore();
  expect(state.state().lightTheme).toBe(APP_THEME.LIGHT);
  expect(state.state().darkTheme).toBe(APP_THEME.DARK);
  state.setDefaultTheme('light', APP_THEME.GITHUB_DARK);
  state.setDefaultTheme('dark', APP_THEME.LATTE);
  expect(state.state().lightTheme).toBe(APP_THEME.LIGHT);
  expect(state.state().darkTheme).toBe(APP_THEME.DARK);
  state.setThemeMode('custom');
  expect(state.theme().id).toBe(APP_THEME.LIGHT);
});

it.each([
  ['alucard', APP_THEME.GITHUB_LIGHT],
  ['one-light', APP_THEME.GITHUB_LIGHT],
  ['solarized', APP_THEME.GITHUB_LIGHT],
  ['ayu-light', APP_THEME.GITHUB_LIGHT],
])('migrates discontinued %s preferences to the replacement palette', (previous, replacement): void => {
  stored = { theme: previous, lightTheme: previous, customTheme: previous, darkTheme: 'dracula' };
  const state: ApplicationState = restore();
  expect(state.theme().id).toBe(replacement);
  expect(state.state().customTheme).toBe(replacement);
  state.setThemeMode('system');
  expect(state.theme().id).toBe(replacement);
  systemDark(true);
  expect(state.theme().id).toBe(APP_THEME.GITHUB_DARK);
});

it('migrates a fixed Ayu Dark selection and dark system preference to GitHub Dark', (): void => {
  stored = { theme: 'ayu-dark', darkTheme: 'ayu-dark', lightTheme: 'github', customTheme: 'ayu-dark' };
  const state: ApplicationState = restore();
  expect(state.theme().id).toBe(APP_THEME.GITHUB_DARK);
  expect(state.state().darkTheme).toBe(APP_THEME.GITHUB_DARK);
  state.setThemeMode('system');
  expect(state.theme().id).toBe(APP_THEME.GITHUB_LIGHT);
  systemDark(true);
  expect(state.theme().id).toBe(APP_THEME.GITHUB_DARK);
});
