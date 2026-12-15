import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import {
  provideRouter,
  withComponentInputBinding,
  withHashLocation,
  withNavigationErrorHandler
} from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { routes } from './app.routes';
import { authInterceptor } from './services/auth.interceptor';
import { reloadOnStaleBuild } from './shared/stale-build';

declare const BUILD_ID: string;

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(
      routes,
      withHashLocation(),
      withComponentInputBinding(),
      withNavigationErrorHandler(reloadOnStaleBuild)
    ),
    provideHttpClient(withInterceptors([authInterceptor])),
    provideTranslateService({
      lang: 'es',
      loader: provideTranslateHttpLoader({
        prefix: './i18n/',
        suffix: `.json?v=${BUILD_ID}`
      })
    })
  ]
};