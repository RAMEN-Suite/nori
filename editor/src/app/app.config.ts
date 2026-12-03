import { LocationStrategy } from '@angular/common';
import {
  inject,
  isDevMode,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
  provideZonelessChangeDetection,
  type ApplicationConfig,
} from '@angular/core';
import {
  provideRouter,
  withHashLocation,
  withRouterConfig,
  withViewTransitions,
  type ActivatedRouteSnapshot,
  type ViewTransitionInfo,
} from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { provideTransloco, TranslocoService, type Translation } from '@jsverse/transloco';

import { PARAMETERS } from './app-route-parameters';
import { routes } from './app.routes';
import { DesktopLocationStrategy } from './desktop-location-strategy';
import { Languages } from './i18n/languages';
import { TranslationLoader } from './i18n/translation-loader';
import { ApplicationState } from './states/application.state';
import { CONFIRMATION_DIALOG } from './services/interaction/dialog.service';
import { ConfirmationDialog } from './view/components/dialogs/confirmation/confirmation.dialog';

export const appConfig: ApplicationConfig = {
  providers: [
    { provide: CONFIRMATION_DIALOG, useValue: ConfirmationDialog },
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideTransloco({
      config: {
        availableLangs: [...Languages.supported],
        defaultLang: Languages.defaultLanguage,
        fallbackLang: Languages.defaultLanguage,
        reRenderOnLangChange: true,
        prodMode: !isDevMode(),
      },
      loader: TranslationLoader,
    }),
    provideAppInitializer((): Promise<Translation> => {
      const preferences: ApplicationState = inject(ApplicationState);

      return firstValueFrom(inject(TranslocoService).load(preferences.language()));
    }),
    provideRouter(
      routes,
      withRouterConfig({ paramsInheritanceStrategy: 'always' }),
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition, from, to }: ViewTransitionInfo): void => {
          const preferences: ApplicationState = inject(ApplicationState);

          if (!preferences.isMotionEnabled() || (isWorkspaceRoute(from) && isWorkspaceRoute(to))) {
            transition.skipTransition();

            return;
          }

          if (isWorkspaceRoute(to)) transition.types.add('open-workspace');
        },
      }),
      // Hash URLs keep client routes out of file requests, supporting static hosting and Electron without server rewrites.
      withHashLocation(),
    ),
    ...(window.location.protocol === 'file:' ? [{ provide: LocationStrategy, useClass: DesktopLocationStrategy }] : []),
  ],
};

function isWorkspaceRoute(route: ActivatedRouteSnapshot): boolean {
  return route.routeConfig?.path === `ws/:${PARAMETERS.PROJECT}` || route.children.some(isWorkspaceRoute);
}
