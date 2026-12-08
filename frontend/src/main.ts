import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { environment } from './app/environments/environment';

if (environment.production) {
  const noop = () => {};

  console.log = noop;
  console.debug = noop;
  console.info = noop;
  console.warn = noop;
  console.error = noop;
}

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
