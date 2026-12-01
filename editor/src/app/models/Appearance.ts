export enum APP_THEME {
  SYSTEM = 'system',
  LIGHT = 'light',
  DARK = 'dark',
  CATPPUCCIN = 'catppuccin',
  LATTE = 'latte',
  GITHUB_LIGHT = 'github',
  GITHUB_DARK = 'github-dark',
}

export interface AppTheme {
  readonly id: APP_THEME;
  readonly sushiTheme: string;
  readonly colourScheme: 'system' | 'light' | 'dark';
}

export const DEFAULT_THEME: AppTheme = {
  id: APP_THEME.SYSTEM,
  sushiTheme: 'sushi',
  colourScheme: 'system',
};

export const LIGHT_THEME: AppTheme = { id: APP_THEME.LIGHT, sushiTheme: 'sushi', colourScheme: 'light' };
export const DARK_THEME: AppTheme = { id: APP_THEME.DARK, sushiTheme: 'sushi-dark', colourScheme: 'dark' };

export const APP_THEMES: readonly AppTheme[] = [
  DEFAULT_THEME,
  LIGHT_THEME,
  DARK_THEME,
  { id: APP_THEME.LATTE, sushiTheme: 'nori-latte', colourScheme: 'light' },
  { id: APP_THEME.CATPPUCCIN, sushiTheme: 'nori-catppuccin', colourScheme: 'dark' },
  { id: APP_THEME.GITHUB_LIGHT, sushiTheme: 'nori-github-light', colourScheme: 'light' },
  { id: APP_THEME.GITHUB_DARK, sushiTheme: 'nori-github-dark', colourScheme: 'dark' },
];
