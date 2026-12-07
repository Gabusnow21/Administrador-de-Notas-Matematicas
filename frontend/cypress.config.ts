import { defineConfig } from 'cypress';

export default defineConfig({
  e2e: {
    baseUrl: 'http://localhost:4200',
    specPattern: 'e2e/**/*.cy.ts',
    supportFile: 'e2e/support.ts',
    viewportWidth: 1280,
    viewportHeight: 720,
    video: false,
    // En headless (Electron sin display) la captura llega a agotar el timeout
    // y enmascara el error real de la prueba; se desactiva en corridas CI/local.
    screenshotOnRunFailure: false,
    defaultCommandTimeout: 10000,
    requestTimeout: 10000,
    responseTimeout: 30000,
    env: {
      apiUrl: 'http://localhost:8081/api'
    },
    setupNodeEvents(on, config) {
      on('task', {
        log(message) {
          console.log(message);
          return null;
        }
      });
    }
  }
});
