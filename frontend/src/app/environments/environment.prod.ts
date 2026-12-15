export const environment = {
    production: true,
    apiUrl: '/api', // Usamos ruta relativa para que Nginx haga el proxy
    isDesktop: false,
    //auth: {
      //domain: 'YOUR_AUTH0_DOMAIN', // Reemplaza con tu Dominio de Auth0
      //clientId: 'YOUR_AUTH0_CLIENT_ID', // Reemplaza con tu Client ID de Auth0
     // authorizationParams: {
       // audience: 'YOUR_API_IDENTIFIER', // Reemplaza con el Identificador (Audience) de tu API
        //redirect_uri: window.location.origin,
      //},
      //namespace: 'https://minibooking.com/roles', // Reemplaza con tu Namespace de Auth0 para roles
    //}
};

