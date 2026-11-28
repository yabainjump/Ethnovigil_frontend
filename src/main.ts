import { bootstrapApplication } from '@angular/platform-browser';
import { inject, provideAppInitializer } from '@angular/core';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { sessionExpiryInterceptor } from './app/core/http/session-expiry.interceptor';
import { RouteReuseStrategy, provideRouter, withComponentInputBinding, withPreloading, PreloadAllModules } from '@angular/router';
import { IonicRouteStrategy, provideIonicAngular } from '@ionic/angular';
import { Capacitor } from '@capacitor/core';

import { routes } from './app/app.routes';
import { AppComponent } from './app/app.component';
import { ETHNOBOTANY_REPOSITORY, type EthnobotanyRepository } from './app/core/data/ethnobotany.repository';
import { IndexedDbEthnobotanyRepository } from './app/core/data/indexed-db-ethnobotany.repository';
import { SqliteEthnobotanyRepository } from './app/core/data/sqlite-ethnobotany.repository';
import { AuthSessionService } from './app/core/services/auth-session.service';

function createRepository(): EthnobotanyRepository {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
    ? new SqliteEthnobotanyRepository()
    : new IndexedDbEthnobotanyRepository();
}

bootstrapApplication(AppComponent, {
  providers: [
    { provide: RouteReuseStrategy, useClass: IonicRouteStrategy },
    provideIonicAngular(),
    provideHttpClient(withInterceptors([sessionExpiryInterceptor])),
    { provide: ETHNOBOTANY_REPOSITORY, useFactory: createRepository },
    provideAppInitializer(() => inject(AuthSessionService).restoreSession()),
    provideRouter(routes, withPreloading(PreloadAllModules), withComponentInputBinding()),
  ],
});
