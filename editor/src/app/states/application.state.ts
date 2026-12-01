import {
  computed,
  DOCUMENT,
  DestroyRef,
  effect,
  inject,
  Injectable,
  signal,
  type Signal,
  type WritableSignal,
} from '@angular/core';

import { TranslocoService } from '@jsverse/transloco';

import { Languages, type AppLanguage, type TranslationLanguage } from '../i18n/languages';
import { LocalStorageService } from '../services/persistence/local-storage.service';
import { APP_THEME, APP_THEMES, DEFAULT_THEME, LIGHT_THEME, type AppTheme } from '../models/appearance';

interface State {
  readonly theme: APP_THEME;
  readonly lightTheme: APP_THEME;
  readonly darkTheme: APP_THEME;
  readonly customTheme: APP_THEME;
  readonly animations: boolean;
  readonly language: AppLanguage;
}

const defaultState: State = {
  theme: DEFAULT_THEME.id,
  lightTheme: APP_THEME.LIGHT,
  darkTheme: APP_THEME.DARK,
  customTheme: APP_THEME.LIGHT,
  language: 'system',
  animations: true,
};

/** Preserve appearance preferences when replacing discontinued palettes. */
function storedTheme(value: unknown): AppTheme | undefined {
  const replacements: Readonly<Record<string, APP_THEME>> = {
    'one-light': APP_THEME.GITHUB_LIGHT,
    solarized: APP_THEME.GITHUB_LIGHT,
    'ayu-light': APP_THEME.GITHUB_LIGHT,
    'ayu-dark': APP_THEME.GITHUB_DARK,
    alucard: APP_THEME.GITHUB_LIGHT,
    dracula: APP_THEME.GITHUB_DARK,
  };
  const id: unknown = typeof value === 'string' ? (replacements[value] ?? value) : value;

  return APP_THEMES.find((theme: AppTheme): boolean => theme.id === id);
}

/** Restores and applies appearance, language and animation preferences. */
@Injectable({ providedIn: 'root' })
export class ApplicationState {
  private readonly storageService: LocalStorageService = inject(LocalStorageService);
  private readonly translations: TranslocoService = inject(TranslocoService);
  private readonly document: Document = inject(DOCUMENT);

  private static readonly STORAGE_KEY: string = 'nori.application';
  private readonly systemLanguage: WritableSignal<TranslationLanguage> = signal(Languages.resolve(navigator.languages));
  private readonly preferences: WritableSignal<State> = signal(defaultState);
  private readonly colourPreference: MediaQueryList = window.matchMedia('(prefers-color-scheme: dark)');
  private readonly isSystemDark: WritableSignal<boolean> = signal(this.colourPreference.matches);
  private readonly motionPreference: MediaQueryList = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly isSystemMotionReduced: WritableSignal<boolean> = signal(this.motionPreference.matches);
  public readonly isMotionEnabled: Signal<boolean> = computed(
    (): boolean => this.state().animations && !this.isSystemMotionReduced(),
  );
  public readonly state: Signal<State> = this.preferences.asReadonly();

  public readonly language: Signal<TranslationLanguage> = computed((): TranslationLanguage => {
    const language: AppLanguage = this.state().language;

    return language === 'system' ? this.systemLanguage() : language;
  });
  public readonly theme: Signal<AppTheme> = computed((): AppTheme => {
    const selected: AppTheme = APP_THEMES.find((theme: AppTheme): boolean => theme.id === this.state().theme) ?? DEFAULT_THEME;

    if (selected.id !== APP_THEME.SYSTEM) return selected;

    const id: APP_THEME = this.isSystemDark() ? this.state().darkTheme : this.state().lightTheme;

    return APP_THEMES.find((theme: AppTheme): boolean => theme.id === id) ?? LIGHT_THEME;
  });

  public constructor() {
    const updateSystemMotion: (event: MediaQueryListEvent) => void = (event: MediaQueryListEvent): void =>
      this.isSystemMotionReduced.set(event.matches);

    this.motionPreference.addEventListener('change', updateSystemMotion);
    inject(DestroyRef).onDestroy((): void => this.motionPreference.removeEventListener('change', updateSystemMotion));

    const updateSystemTheme: (event: MediaQueryListEvent) => void = (event: MediaQueryListEvent): void =>
      this.isSystemDark.set(event.matches);

    this.colourPreference.addEventListener('change', updateSystemTheme);
    inject(DestroyRef).onDestroy((): void => this.colourPreference.removeEventListener('change', updateSystemTheme));

    const updateSystemLanguage: () => void = (): void => this.systemLanguage.set(Languages.resolve(navigator.languages));

    window.addEventListener('languagechange', updateSystemLanguage);
    inject(DestroyRef).onDestroy((): void => window.removeEventListener('languagechange', updateSystemLanguage));

    this.preferences.set(this.restorePreferences());
    this.translations.setActiveLang(this.language());
    effect((): void => {
      this.translations.setActiveLang(this.language());
      this.document.documentElement.lang = this.language();
    });
    effect((): void => this.storageService.set(ApplicationState.STORAGE_KEY, this.state()));
  }

  public setTheme(theme: APP_THEME): void {
    if (!APP_THEMES.some((candidate: AppTheme): boolean => candidate.id === theme)) return;

    this.preferences.update((state: State): State => ({
      ...state,
      theme,
      customTheme: theme === APP_THEME.SYSTEM ? state.customTheme : theme,
    }));
  }

  public setThemeMode(mode: 'system' | 'custom'): void {
    this.setTheme(mode === 'system' ? APP_THEME.SYSTEM : this.state().customTheme);
  }

  public setDefaultTheme(scheme: 'light' | 'dark', theme: APP_THEME): void {
    if (!APP_THEMES.some((candidate: AppTheme): boolean => candidate.id === theme && candidate.colourScheme === scheme)) return;

    this.preferences.update((state: State): State => ({
      ...state,
      [scheme === 'light' ? 'lightTheme' : 'darkTheme']: theme,
    }));
  }

  public setAnimations(animations: boolean): void {
    this.preferences.update((state: State): State => ({ ...state, animations }));
  }

  public setLanguage(language: AppLanguage): void {
    this.preferences.update((state: State): State => ({ ...state, language }));
  }

  private restorePreferences(): State {
    const stored: unknown = this.storageService.get(ApplicationState.STORAGE_KEY, 'application');

    if (typeof stored !== 'object' || stored === null) return defaultState;

    const theme: AppTheme | undefined = 'theme' in stored ? storedTheme(stored.theme) : undefined;
    const language: AppLanguage | undefined =
      'language' in stored
        ? Languages.options.find((candidate: AppLanguage): boolean => candidate === stored.language)
        : undefined;
    const animations: unknown = 'animations' in stored ? stored.animations : undefined;

    return {
      ...this.restoreThemeDefaults(stored, theme),
      language: language ?? defaultState.language,
      theme: theme?.id ?? defaultState.theme,
      animations: typeof animations === 'boolean' ? animations : defaultState.animations,
    };
  }

  private restoreThemeDefaults(stored: object, selected?: AppTheme): Pick<State, 'lightTheme' | 'darkTheme' | 'customTheme'> {
    const defaultTheme: (key: 'lightTheme' | 'darkTheme', scheme: 'light' | 'dark') => APP_THEME = (
      key: 'lightTheme' | 'darkTheme',
      scheme: 'light' | 'dark',
    ): APP_THEME => {
      const value: unknown =
        key === 'lightTheme'
          ? 'lightTheme' in stored
            ? stored.lightTheme
            : undefined
          : 'darkTheme' in stored
            ? stored.darkTheme
            : undefined;
      const theme: AppTheme | undefined = storedTheme(value);

      return theme?.colourScheme === scheme ? theme.id : defaultState[key];
    };
    const custom: AppTheme | undefined = storedTheme('customTheme' in stored ? stored.customTheme : selected?.id);

    return {
      lightTheme: defaultTheme('lightTheme', 'light'),
      darkTheme: defaultTheme('darkTheme', 'dark'),
      customTheme: custom && custom.colourScheme !== 'system' ? custom.id : defaultState.customTheme,
    };
  }
}
