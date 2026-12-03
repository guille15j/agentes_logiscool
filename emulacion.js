/* === emulacion.js ===
 * Capa de emulación y orquestación del chat de clase (300 mensajes en ./chat.json).
 *
 * ARQUITECTURA EXTENSIBLE (LLM REAL / WEBHOOKS MAKE / N8N):
 * -----------------------------------------------------------------------------
 * Este módulo encapsula toda la lógica de consulta al corpus y generación de
 * respuestas/decisiones de los nodos (`agente`, `condicion`, `accion`) detrás
 * de un contrato único y asíncrono:
 *
 *   TallerEmulacion.ejecutarNodo({ nodo, mensaje, contexto, historial, reglas })
 *     -> Promise<{ texto: string, categoria: string, coincidencias: Array, fuente: string }>
 *
 *   TallerEmulacion.evaluarCondicion({ nodo, mensaje, contexto, historial })
 *     -> Promise<{ cumple: boolean, razon: string, fuente: string }>
 *
 * PUNTOS DE EXTENSIÓN FUTUROS:
 * 1. Conectar un LLM real (Claude API / Gemini API) o un backend proxy:
 *    Llama a `TallerEmulacion.configurar({ proveedorExterno: async (op, payload) => ... })`
 *    donde `op` es `'ejecutar_nodo'` o `'evaluar_condicion'`. Si `proveedorExterno`
 *    devuelve un resultado válido, se usa directamente; si falla o no está
 *    configurado, hace fallback transparente al motor local sobre `chat.json`.
 * 2. Conectar un webhook de Make / n8n:
 *    Configura `TallerEmulacion.configurar({ webhookUrl: 'https://hook.eu1.make.com/...' })`
 *    para enviar `{ op, nodo, mensaje, contexto, muestrasChat }` y recibir
 *    `{ texto, cumple, razon }` respetando el mismo contrato.
 */
(function (global) {
  'use strict';

  var STOPWORDS = {
    el: 1, la: 1, los: 1, las: 1, un: 1, una: 1, unos: 1, unas: 1,
    de: 1, del: 1, al: 1, a: 1, en: 1, con: 1, por: 1, para: 1, sin: 1,
    y: 1, o: 1, que: 1, es: 1, son: 1, hay: 1, me: 1, te: 1, se: 1, lo: 1,
    le: 1, les: 1, nos: 1, os: 1, mi: 1, tu: 1, su: 1, mis: 1, tus: 1, sus: 1,
    como: 1, mas: 1, pero: 1, si: 1, no: 1, ya: 1, hoy: 1, manana: 1, ayer: 1,
    hola: 1, alguien: 1, sabe: 1, favor: 1, gracias: 1, porfa: 1
  };

  var TEMAS_KEYWORDS = {
    urgencias: ['urgente', 'urgencia', 'ayuda', 'emergencia', 'error', 'fallo', 'problema', 'caido', 'bloqueado', 'cerrado', 'retraso', 'perdido', 'agua', 'luz'],
    deberes: ['deberes', 'tarea', 'tareas', 'ejercicio', 'ejercicios', 'ficha', 'pagina', 'redaccion', 'boceto', 'resumen', 'entregar', 'entrega', 'cuaderno'],
    avisos: ['aviso', 'avisos', 'recordatorio', 'recordad', 'excursion', 'autorizacion', 'cambio', 'aula', 'circular', 'reunion', 'tutoria', 'delegada', 'tutora'],
    examenes: ['examen', 'examenes', 'control', 'nota', 'notas', 'recuperacion', 'test', 'evaluacion', 'rubrica', 'revision', 'temas'],
    materiales: ['material', 'materiales', 'libro', 'apuntes', 'pdf', 'calculadora', 'bata', 'regla', 'compas', 'escuadra', 'pendrive', 'usb', 'plantilla', 'diccionario'],
    horarios: ['hora', 'horas', 'horario', 'horarios', 'recreo', 'salida', 'autobus', 'gimnasio', 'pabellon', 'biblioteca'],
    dudas: ['duda', 'dudas', 'como', 'diferencia', 'calcula', 'formula', 'sintaxis', 'significa', 'explica', 'entiendo', 'por que'],
    extraescolares: ['entrenamiento', 'baloncesto', 'voleibol', 'ajedrez', 'robotica', 'teatro', 'coro', 'fotografia', 'torneo', 'liga', 'feria', 'extraescolar'],
    bromas: ['broma', 'bromas', 'jaja', 'jajaja', 'chiste', 'mitocondria', 'croissant', 'pokemon', 'patata', 'poker', 'velas'],
    convivencia: ['cumpleanos', 'felicidades', 'amigo invisible', 'quedamos', 'biblioteca', 'botella', 'estuche', 'gracias', 'compis']
  };

  var ETIQUETAS_TEMA = {
    urgencias: 'URGENCIA',
    deberes: 'DEBERES',
    avisos: 'AVISO',
    examenes: 'EXÁMENES',
    materiales: 'MATERIALES',
    horarios: 'HORARIOS',
    dudas: 'DUDA',
    extraescolares: 'EXTRAESCOLARES',
    bromas: 'BROMA',
    convivencia: 'CONVIVENCIA',
    general: 'CHAT'
  };

  var _mensajes = [];
  var _cargado = false;
  var _promesaCarga = null;
  var _opts = {
    urlChat: './chat.json',
    proveedorExterno: null, // async function(op, payload) -> { texto?, cumple?, razon? }
    webhookUrl: '',         // URL opcional de Make / n8n / proxy LLM
    timeoutMs: 5000
  };

  function normalizar(str) {
    return String(str || '')
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function tokenizar(str) {
    var norm = normalizar(str);
    if (!norm) return [];
    return norm.split(' ').filter(function (w) {
      return w.length >= 2 && !STOPWORDS[w];
    });
  }

  function recortar(s, n) {
    s = String(s || '').trim();
    return s.length > n ? s.slice(0, n - 1) + '…' : s;
  }

  function configurar(nuevasOpts) {
    if (!nuevasOpts || typeof nuevasOpts !== 'object') return;
    Object.keys(nuevasOpts).forEach(function (k) {
      _opts[k] = nuevasOpts[k];
    });
  }

  async function cargarChat(forzar) {
    if (_cargado && !forzar) return _mensajes;
    if (_promesaCarga && !forzar) return _promesaCarga;

    _promesaCarga = (async function () {
      try {
        var res = await fetch(_opts.urlChat, { cache: 'no-store' });
        if (!res.ok) throw new Error('HTTP ' + res.status);
        var data = await res.json();
        if (Array.isArray(data)) {
          _mensajes = data.map(function (m, idx) {
            var texto = String(m.texto || '');
            var tema = normalizar(m.tema || '') || detectarTemaTexto(texto);
            return {
              id: m.id != null ? m.id : (idx + 1),
              autor: String(m.autor || 'Compañero/a'),
              rol: String(m.rol || 'alumno'),
              hora: String(m.hora || ''),
              tema: tema,
              texto: texto,
              _norm: normalizar(texto + ' ' + tema + ' ' + (m.autor || '')),
              _tokens: tokenizar(texto + ' ' + tema)
            };
          });
          _cargado = true;
        }
      } catch (e) {
        _mensajes = [];
      } finally {
        _promesaCarga = null;
      }
      return _mensajes;
    })();

    return _promesaCarga;
  }

  function detectarTemaTexto(texto) {
    var norm = normalizar(texto);
    var tokens = tokenizar(texto);
    var mejorTema = 'general';
    var mejorPuntos = 0;

    Object.keys(TEMAS_KEYWORDS).forEach(function (tema) {
      var kws = TEMAS_KEYWORDS[tema];
      var pts = 0;
      for (var i = 0; i < kws.length; i++) {
        var kw = kws[i];
        if (norm.indexOf(kw) !== -1) {
          pts += kw.indexOf(' ') !== -1 ? 3 : 2;
        } else {
          for (var j = 0; j < tokens.length; j++) {
            if (tokens[j].indexOf(kw) === 0 || kw.indexOf(tokens[j]) === 0) {
              pts += 1;
              break;
            }
          }
        }
      }
      if (pts > mejorPuntos) {
        mejorPuntos = pts;
        mejorTema = tema;
      }
    });

    return mejorTema;
  }

  function buscarMensajes(consulta, filtros) {
    filtros = filtros || {};
    var temaFiltro = filtros.tema ? normalizar(filtros.tema) : '';
    var rolFiltro = filtros.rol ? normalizar(filtros.rol) : '';
    var limite = Number(filtros.limite || 5);
    var normQ = normalizar(consulta);
    var tokensQ = tokenizar(consulta);

    var candidatos = _mensajes.filter(function (m) {
      if (temaFiltro && m.tema !== temaFiltro) return false;
      if (rolFiltro && normalizar(m.rol) !== rolFiltro) return false;
      return true;
    });

    if (!normQ && !tokensQ.length) {
      return candidatos.slice(-limite).reverse();
    }

    var puntuados = [];
    for (var i = 0; i < candidatos.length; i++) {
      var m = candidatos[i];
      var score = 0;
      if (normQ.length >= 4 && m._norm.indexOf(normQ) !== -1) {
        score += 10;
      }
      for (var t = 0; t < tokensQ.length; t++) {
        var tok = tokensQ[t];
        if (m._tokens.indexOf(tok) !== -1) {
          score += 3;
        } else if (m._norm.indexOf(tok) !== -1) {
          score += 1.5;
        }
      }
      if (temaFiltro && m.tema === temaFiltro) score += 2;
      if (m.rol === 'tutora' || m.rol === 'docente' || m.rol === 'delegada') score += 0.5;
      if (score > 0) {
        puntuados.push({ msg: m, score: score });
      }
    }

    puntuados.sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return Number(b.msg.id) - Number(a.msg.id);
    });

    return puntuados.slice(0, limite).map(function (x) { return x.msg; });
  }

  function resumenPorTemas() {
    var conteo = {};
    _mensajes.forEach(function (m) {
      conteo[m.tema] = (conteo[m.tema] || 0) + 1;
    });
    return conteo;
  }

  function detectarIntencionPrompt(prompt) {
    var p = normalizar(prompt);
    if (!p) return 'general';
    if (/clasific|categor|etiquet|orden/.test(p)) return 'clasificar';
    if (/resum|sintetiz|perdido|que ha pasado|que paso/.test(p)) return 'resumir';
    if (/avis|notific|delegad|tutor|alert/.test(p)) return 'avisar';
    if (/respond|contest|ayud|explic|duda/.test(p)) return 'responder';
    if (/filtr|segur|privad|clave|contrasena|no compart/.test(p)) return 'proteger';
    return 'responder';
  }

  function detectarTemaEnPrompt(prompt) {
    var p = normalizar(prompt);
    var temas = Object.keys(TEMAS_KEYWORDS);
    for (var i = 0; i < temas.length; i++) {
      var t = temas[i];
      if (p.indexOf(t) !== -1) return t;
      var kws = TEMAS_KEYWORDS[t];
      for (var j = 0; j < kws.length; j++) {
        if (kws[j].length >= 4 && p.indexOf(kws[j]) !== -1) return t;
      }
    }
    return '';
  }

  async function intentarProveedorExterno(op, payload) {
    // 1. Hook programático en memoria (Claude / Gemini / SDK propio)
    if (typeof _opts.proveedorExterno === 'function') {
      try {
        var r1 = await _opts.proveedorExterno(op, payload);
        if (r1 && (typeof r1.texto === 'string' || typeof r1.cumple === 'boolean')) {
          r1.fuente = r1.fuente || 'proveedor_externo';
          return r1;
        }
      } catch (e) {}
    }
    // 2. Webhook externo (Make / n8n / proxy HTTP)
    if (_opts.webhookUrl) {
      var ctl = new AbortController();
      var to = setTimeout(function () { ctl.abort(); }, _opts.timeoutMs || 5000);
      try {
        var res = await fetch(_opts.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(Object.assign({ op: op }, payload)),
          signal: ctl.signal
        });
        if (res.ok) {
          var r2 = await res.json();
          if (r2 && (typeof r2.texto === 'string' || typeof r2.cumple === 'boolean')) {
            r2.fuente = 'webhook';
            return r2;
          }
        }
      } catch (e) {} finally {
        clearTimeout(to);
      }
    }
    return null;
  }

  async function ejecutarNodo(params) {
    await cargarChat();
    params = params || {};
    var nodo = params.nodo || {};
    var mensaje = String(params.mensaje || '');
    var contexto = String(params.contexto || mensaje);
    var prompt = String(nodo.prompt || '');
    var props = nodo.propiedades || {};

    var temaMsg = detectarTemaTexto(mensaje + ' ' + contexto);
    var temaPrompt = detectarTemaEnPrompt(prompt);
    var temaBusqueda = temaMsg !== 'general' ? temaMsg : temaPrompt;
    var coincidencias = buscarMensajes(mensaje + ' ' + contexto, {
      tema: temaBusqueda && temaBusqueda !== 'general' ? temaBusqueda : '',
      limite: 4
    });
    if (!coincidencias.length) {
      coincidencias = buscarMensajes(mensaje, { limite: 3 });
    }

    var externo = await intentarProveedorExterno('ejecutar_nodo', {
      nodo: { id: nodo.id, tipo: nodo.tipo, titulo: nodo.titulo, prompt: prompt, propiedades: props },
      mensaje: mensaje,
      contexto: contexto,
      muestrasChat: coincidencias.map(function (c) {
        return { autor: c.autor, rol: c.rol, hora: c.hora, tema: c.tema, texto: c.texto };
      })
    });
    if (externo && externo.texto) {
      return {
        texto: externo.texto,
        categoria: ETIQUETAS_TEMA[temaMsg] || 'CHAT',
        coincidencias: coincidencias,
        fuente: externo.fuente
      };
    }

    // --- Simulación local enriquecida con chat.json ---
    var etq = ETIQUETAS_TEMA[temaMsg] || 'CHAT';
    var intencion = detectarIntencionPrompt(prompt);
    var normMsg = normalizar(mensaje);
    var pideResumenGlobal = /resum|perdido|300|todo el chat|que ha pasado/.test(normMsg) || intencion === 'resumir';

    if (nodo.tipo === 'accion') {
      var destino = props.email || 'clase@ejemplo.org';
      var refAccion = coincidencias[0]
        ? ' (ref. chat ' + coincidencias[0].hora + ' · ' + coincidencias[0].autor + ')'
        : '';
      var cuerpoAccion = prompt
        ? recortar(prompt, 55) + ' → «' + recortar(contexto || mensaje, 65) + '»'
        : '«' + recortar(contexto || mensaje, 75) + '»';
      return {
        texto: '📧 Aviso listo para ' + destino + ' [' + etq + ']: ' + cuerpoAccion + refAccion,
        categoria: etq,
        coincidencias: coincidencias,
        fuente: 'local_chat_json'
      };
    }

    if (pideResumenGlobal && _mensajes.length) {
      var stats = resumenPorTemas();
      var filtroTema = temaPrompt || (temaMsg !== 'general' ? temaMsg : '');
      if (filtroTema && stats[filtroTema]) {
        var ejemplosTema = buscarMensajes('', { tema: filtroTema, limite: 3 });
        var detalleTema = ejemplosTema.map(function (m) {
          return m.autor + ' (' + m.hora + '): «' + recortar(m.texto, 58) + '»';
        }).join(' · ');
        return {
          texto: '[' + (ETIQUETAS_TEMA[filtroTema] || filtroTema.toUpperCase()) + '] Hay ' + stats[filtroTema] +
            ' mensajes sobre ' + filtroTema + ' en el chat. Destacados: ' + detalleTema,
          categoria: ETIQUETAS_TEMA[filtroTema] || etq,
          coincidencias: ejemplosTema,
          fuente: 'local_chat_json'
        };
      }
      return {
        texto: '📊 Resumen del chat (' + _mensajes.length + ' mensajes analizados): ' +
          '📚 ' + (stats.deberes || 0) + ' deberes · ' +
          '📣 ' + (stats.avisos || 0) + ' avisos · ' +
          '📝 ' + (stats.examenes || 0) + ' exámenes · ' +
          '🚨 ' + (stats.urgencias || 0) + ' urgencias · ' +
          '❓ ' + (stats.dudas || 0) + ' dudas.',
        categoria: 'RESUMEN',
        coincidencias: coincidencias,
        fuente: 'local_chat_json'
      };
    }

    var cita = coincidencias[0]
      ? ' Según el chat (' + coincidencias[0].autor + ', ' + coincidencias[0].hora + '): «' + recortar(coincidencias[0].texto, 72) + '».'
      : '';

    var respuesta;
    if (intencion === 'clasificar') {
      respuesta = '[' + etq + '] Mensaje clasificado como ' + etq.toLowerCase() +
        ': «' + recortar(mensaje, 60) + '».' + cita;
    } else if (intencion === 'avisar') {
      respuesta = '[' + etq + '] Borrador de aviso para la clase: «' + recortar(contexto || mensaje, 68) + '».' + cita;
    } else if (intencion === 'proteger') {
      respuesta = '[' + etq + '] Revisado sin exponer datos privados: «' + recortar(mensaje, 60) + '».' + cita;
    } else {
      respuesta = '[' + etq + '] ' + (coincidencias[0]
        ? 'Encontré información relacionada en el chat de clase.' + cita
        : 'He analizado tu mensaje («' + recortar(mensaje, 60) + '») siguiendo tus instrucciones.');
    }

    return {
      texto: respuesta,
      categoria: etq,
      coincidencias: coincidencias,
      fuente: 'local_chat_json'
    };
  }

  async function evaluarCondicion(params) {
    await cargarChat();
    params = params || {};
    var nodo = params.nodo || {};
    var mensaje = String(params.mensaje || '');
    var contexto = String(params.contexto || '');
    var regla = String(nodo.prompt || '');

    var externo = await intentarProveedorExterno('evaluar_condicion', {
      nodo: { id: nodo.id, titulo: nodo.titulo, prompt: regla },
      mensaje: mensaje,
      contexto: contexto
    });
    if (externo && typeof externo.cumple === 'boolean') {
      return {
        cumple: externo.cumple,
        razon: externo.razon || (externo.cumple ? 'Condición cumplida' : 'Condición no cumplida'),
        fuente: externo.fuente
      };
    }

    var normRegla = normalizar(regla);
    var combinado = mensaje + ' ' + contexto;
    var temaDetectado = detectarTemaTexto(combinado);
    var temaBuscado = detectarTemaEnPrompt(regla);

    if (temaBuscado) {
      var okTema = temaDetectado === temaBuscado;
      return {
        cumple: okTema,
        razon: 'Tema detectado: ' + (ETIQUETAS_TEMA[temaDetectado] || temaDetectado),
        fuente: 'local_chat_json'
      };
    }

    if (/broma|chiste|jaja/.test(normRegla)) {
      return { cumple: temaDetectado === 'bromas', razon: 'Detección de broma/humor', fuente: 'local_chat_json' };
    }
    if (/tutor|profesor|profe|delegad|oficial/.test(normRegla)) {
      var refs = buscarMensajes(mensaje, { limite: 1 });
      var esOficial = refs.length > 0 && (refs[0].rol === 'tutora' || refs[0].rol === 'docente' || refs[0].rol === 'delegada');
      return { cumple: esOficial, razon: esOficial ? 'Confirmado por ' + refs[0].autor : 'Sin confirmación oficial', fuente: 'local_chat_json' };
    }

    // Por defecto evalúa urgencia o incidencia relevante
    var esUrgente = temaDetectado === 'urgencias' || /urgente|emergencia|fallo|error|caido|ayuda|problema/.test(normalizar(combinado));
    return {
      cumple: esUrgente,
      razon: esUrgente ? 'Detectada prioridad/urgencia' : 'Mensaje ordinario (' + (ETIQUETAS_TEMA[temaDetectado] || 'CHAT') + ')',
      fuente: 'local_chat_json'
    };
  }

  global.TallerEmulacion = {
    configurar: configurar,
    cargarChat: cargarChat,
    buscarMensajes: buscarMensajes,
    resumenPorTemas: resumenPorTemas,
    detectarTemaTexto: detectarTemaTexto,
    ejecutarNodo: ejecutarNodo,
    evaluarCondicion: evaluarCondicion,
    totalMensajes: function () { return _mensajes.length; }
  };
})(window);