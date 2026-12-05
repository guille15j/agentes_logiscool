(function (global) {
  'use strict';

  global.TALLER_IA_DEFAULT = {
    iaActiva: false,
    proveedor: 'gemini',
    endpoint: '',
    modelo: 'gemini-2.5-flash',
    apiKey: '',
    fallbackAutomatico: true,
    cooldownLimiteMs: 60000,
    desactivarCheckboxEnLimite: false
  };

  global.TALLER_CONFIG_READY = fetch('./config.json', { cache: 'no-store' })
    .then(function (response) {
      if (!response.ok) throw new Error('No se pudo cargar config.json');
      return response.json();
    })
    .then(function (config) {
      global.TALLER_CONFIG = Object.assign({
        appsScriptUrl: '',
        codigoDefecto: 'AGENTE1',
        pollMs: 3500
      }, config || {});
      return global.TALLER_CONFIG;
    })
    .catch(function (error) {
      console.error(error);
      global.TALLER_CONFIG = {
        appsScriptUrl: '',
        codigoDefecto: 'AGENTE1',
        pollMs: 3500
      };
      return global.TALLER_CONFIG;
    });
})(window);
