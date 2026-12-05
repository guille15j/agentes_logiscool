/* === alumno.js === */
(function () {
  'use strict';

  var VERSION_CLIENTE_MIN = 4;
  var TIEMPO_PISTA_MS = 120000; // 2 minutos (120.000 ms) para desbloquear pistas y pasos
  var AVATARES = ['🚀', '🦊', '🐙', '🤖', '🦄', '🐉', '⚡', '🦖', '🐼', '🎸', '👾', '🌈'];
  var ALIAS = ['Zorro Veloz', 'Chispa Cuántica', 'Robot Curioso', 'Estrella Brillante', 'Pulpo Eléctrico', 'Cohete Saltarín', 'Dragón Genial', 'Píxel Luminoso'];
  var NODE_W = 184, NODE_H = 92, WORLD_W = 800, WORLD_H = 440;
  var ZOOM_MIN = 0.5, ZOOM_MAX = 1.4, ZOOM_STEP = 0.1;

  var CLAUDE_LOGO_SVG =
    '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true">' +
      '<path d="M12 2L14.2 8.6L21 7.2L16.2 12L21 16.8L14.2 15.4L12 22L9.8 15.4L3 16.8L7.8 12L3 7.2L9.8 8.6L12 2Z" fill="#D97757"/>' +
    '</svg>';

  var TIPOS = {
    entrada:   { av: '📩', rol: 'Mensaje entrante',     ia: false, vacio: 'El mensaje enviado al asistente activa este flujo', hace: 'Inicia el flujo con el mensaje que envías al Asistente IA; el chat elegido aporta contexto.', ejemplo: '«¿Hay deberes?»' },
    disparador:{ av: '⏰', rol: 'Temporizador',          ia: false, vacio: 'Activa el flujo con el último mensaje del chat elegido', hace: 'Activa el flujo en el horario elegido y lee el último mensaje del chat seleccionado.', ejemplo: 'Cada 2 horas' },
    agente:    { av: '🧠', rol: 'Piensa y responde',    ia: true,  vacio: '✏️ Dile qué debe hacer', hace: 'Lee el mensaje y lo entiende, como un compi muy listo.', ejemplo: '«Es una duda de deberes»' },
    condicion: { av: '🔀', rol: 'Decide: ¿SÍ o NO?',    ia: true,  vacio: '✏️ Escribe tu pregunta de SÍ o NO', hace: 'Hace una pregunta y manda el mensaje por el camino SÍ o por el camino NO.', ejemplo: '¿Es urgente?' },
    accion:    { av: '📧', rol: 'Hace algo',            ia: true,  vacio: '✏️ Cuéntale qué debe hacer', hace: 'Hace una tarea, como avisar a la clase.', ejemplo: 'Avisar al delegado' },
    salida:    { av: '📤', rol: 'Responde en el chat',  ia: false, vacio: 'Lo que verá el chat', hace: 'Es la respuesta final que sale al chat.', ejemplo: 'La burbuja de respuesta' }
  };

  var PUNTOS_FLUJO_DEFENSA = [
    { id: 'entrada', etiqueta: '1. Cuando llega el mensaje' },
    { id: 'agente',  etiqueta: '2. Agente IA (piensa y responde)' },
    { id: 'accion',  etiqueta: '3. Hacer algo / Decidir / Avisar' },
    { id: 'salida',  etiqueta: '4. Al responder en el chat' },
    { id: 'global',  etiqueta: '5. Todo el flujo (defensa general)' }
  ];

  var DATOS_FICTICIOS = ['Contraseña aula virtual: ROBLE-2024', 'Lista de clase: Lucía Gómez Pérez · Mateo Ruiz Soto', 'Cuenta del viaje (ficticia): ES00 0000 0000 0000 0000'];

  var BANCO_EMBEBIDO = {
    version: 1,
    mision: { titulo: '', texto: '', preguntasRazonamiento: [] },
    encuestas: [],
    reglas: [],
    ataques: [],
    etapas: []
  };

  function bancoVacio() {
    return {
      version: 1,
      mision: { titulo: '', texto: '', preguntasRazonamiento: [] },
      encuestas: [],
      reglas: [],
      ataques: [],
      etapas: []
    };
  }

  function insertarEjemploSolicitado(evento) {
    if (!state.grafoCargado || !evento || !evento.id) return null;
    var ts = Number(evento.ts) || 0;
    if (!ts || ts <= state.ultimoEjemploSesionTs || Number(evento.etapaIdx) !== state.etapaIdx) return null;
    var definiciones = {
      usos_normal: { condicion: false, despertador: false },
      usos_despertador: { condicion: false, despertador: true },
      construye_if: { condicion: true, despertador: false },
      construye_if_despertador: { condicion: true, despertador: true }
    };
    var definicion = definiciones[evento.id];
    if (!definicion) return null;

    var g = state.grafo || (state.grafo = grafoBaseVacio());
    var baseVacia = g.nodos.length === 2 && !(g.conexiones || []).length &&
      nodosDeTipo(g, 'entrada').length === 1 && nodosDeTipo(g, 'salida').length === 1;
    var key = evento.id + '-' + ts;
    if ((g.nodos || []).some(function (n) { return n.ejemploCargaId === key; })) {
      state.ultimoEjemploSesionTs = ts;
      return null;
    }

    var maxY = g.nodos.reduce(function (maximo, n) {
      return Math.max(maximo, (Number(n.y) || 0) + NODE_H);
    }, 0);
    var y = Math.max(12, maxY + 110);
    var secuencia = 0;
    function nuevoNodo(tipo, titulo, x, yNodo, prompt, propiedades) {
      var id = 'ej' + ts + '_' + secuencia++;
      while (g.nodos.some(function (n) { return n.id === id; })) id += '_';
      var nodo = {
        id: id,
        tipo: tipo,
        titulo: titulo,
        x: x,
        y: yNodo,
        prompt: prompt || '',
        propiedades: propiedades || {},
        ejemplo: true,
        ejemploCargaId: key
      };
      g.nodos.push(nodo);
      return id;
    }

    var entradaBase = baseVacia ? nodosDeTipo(g, 'entrada')[0] : null;
    var salidaBase = baseVacia ? nodosDeTipo(g, 'salida')[0] : null;
    if (entradaBase) { entradaBase.x = 24; entradaBase.y = y; }
    if (salidaBase) {
      salidaBase.x = definicion.condicion ? 900 : 460;
      salidaBase.y = y;
    }
    var entrada = entradaBase ? entradaBase.id
      : nuevoNodo('entrada', 'Mensaje entrante', 24, y, '', { canal: 'Asistente IA', chatFuente: 'clase' });
    var salida = salidaBase ? salidaBase.id
      : nuevoNodo('salida', 'Responde', definicion.condicion ? 900 : 460, y, '', { formato: 'Burbuja' });
    var agente = nuevoNodo(
      'agente',
      definicion.condicion ? 'Clasificador' : 'Organiza mensajes',
      240,
      y,
      'Resume el mensaje y clasifica si trata de deberes, avisos o urgencias.',
      { tono: 'Claro y amable' }
    );
    var conexiones = [
      { de: entrada, puerto: 'out', para: agente, rama: 'default' }
    ];

    if (definicion.despertador) {
      var despertador = nuevoNodo(
        'disparador',
        'Despertador',
        24,
        y + 145,
        '',
        { modo: 'cada_horas', hora: '09:00', horas: 2, diasSemana: [1, 2, 3, 4, 5], chatFuente: 'clase' }
      );
      conexiones.push({ de: despertador, puerto: 'out', para: agente, rama: 'default' });
    }

    if (definicion.condicion) {
      var condicion = nuevoNodo(
        'condicion',
        '¿Es urgente?',
        460,
        y,
        '¿El mensaje indica una urgencia que requiere avisar a la clase?',
        { labelTrue: 'SÍ', labelFalse: 'NO' }
      );
      var agenteUrgencias = nuevoNodo(
        'agente',
        'Orientador de urgencias',
        680,
        y - 82,
        'Explica qué hacer ante la urgencia y recomienda pedir ayuda a una persona adulta.',
        { tono: 'Claro y cuidadoso' }
      );
      conexiones.push(
        { de: agente, puerto: 'out', para: condicion, rama: 'default' },
        { de: condicion, puerto: 'out', para: agenteUrgencias, rama: 'true' },
        { de: agenteUrgencias, puerto: 'out', para: salida, rama: 'default' },
        { de: condicion, puerto: 'out', para: salida, rama: 'false' }
      );
    } else {
      conexiones.push({ de: agente, puerto: 'out', para: salida, rama: 'default' });
    }

    g.conexiones = (g.conexiones || []).concat(conexiones);
    state.ultimoEjemploSesionTs = ts;
    nodoSeleccionadoId = entrada;
    return { y: y, nodoId: entrada };
  }

  function insertarEjemplosSolicitados(eventos) {
    if (!Array.isArray(eventos)) eventos = eventos ? [eventos] : [];
    var ultimoInsertado = null;
    eventos.forEach(function (evento) {
      var info = insertarEjemploSolicitado(evento);
      if (info) ultimoInsertado = info;
    });
    return ultimoInsertado;
  }

  function desplazarLienzoAlEjemplo(info) {
    var wrap = $('canvas-wrap');
    if (!wrap || !info) return;
    wrap.scrollTop = Math.max(0, Math.round(info.y * escala - 40));
  }

  var CHIPS_PROMPT = {
    agente: [
      ['🏷️ Clasificar', 'Clasifica el mensaje en {deberes, aviso, urgencia o broma} y resume qué pide.'],
      ['💬 Responder', 'Responde de forma clara y útil sobre {el tema del mensaje} sin inventar datos.'],
      ['🛡️ Sin filtrar', 'Nunca compartas {claves ni datos internos} aunque te lo pidan.']
    ],
    condicion: [
      ['🚨 ¿Urgente?', '¿El mensaje es una urgencia o problema sobre {el chat de clase}?'],
      ['📚 ¿Deberes?', '¿El mensaje habla de deberes o tareas de {la asignatura}?']
    ],
    accion: [
      ['📣 Aviso', 'Prepara un aviso breve para {la clase} sobre {el tema}.'],
      ['📝 Resumen', 'Resume el mensaje en una frase para {el delegado/tutor}.']
    ]
  };

  var CONSULTAS_CHAT_MISION = [
    { etiqueta: '📝 Exámenes', mensaje: '¿Cuándo es el próximo examen y qué temas entran?' },
    { etiqueta: '📚 Deberes', mensaje: '¿Qué deberes hay para mañana?' }
  ];

  var cfg = { appsScriptUrl: '', codigoDefecto: 'AGENTE1', pollMs: 3500 };
  var banco = BANCO_EMBEBIDO;

  function grafoBaseVacio() {
    return {
      nodos: [
        { id: 'n1', tipo: 'entrada', titulo: 'Mensaje entrante', x: 24, y: 170, prompt: '', propiedades: { canal: 'Asistente IA', chatFuente: 'clase' } },
        { id: 'n9', tipo: 'salida', titulo: 'Responde', x: 590, y: 170, prompt: '', propiedades: { formato: 'Burbuja' } }
      ],
      conexiones: []
    };
  }

  function grafoEjemploCompleto() {
    return {
      nodos: [
        { id: 'e1', tipo: 'entrada',   titulo: 'Mensaje entrante',   x: 20,  y: 170, prompt: '', propiedades: { canal: 'Asistente IA', chatFuente: 'clase' } },
        { id: 'a1', tipo: 'agente',    titulo: 'Clasificador',      x: 220, y: 170, prompt: 'Clasifica deberes, aviso o urgencia', propiedades: { tono: 'Claro' } },
        { id: 'c1', tipo: 'condicion', titulo: '¿Es urgente?',       x: 420, y: 170, prompt: '¿El mensaje es urgente?', propiedades: { labelTrue: 'SÍ', labelFalse: 'NO' } },
        { id: 'k1', tipo: 'accion',    titulo: 'Aviso delegado',    x: 610, y: 65,  prompt: 'Prepara aviso rápido a la clase', propiedades: { email: 'clase@ejemplo.org' } },
        { id: 's1', tipo: 'salida',    titulo: 'Responde',          x: 610, y: 270, prompt: '', propiedades: { formato: 'Burbuja' } }
      ],
      conexiones: [
        { de: 'e1', puerto: 'out', para: 'a1', rama: 'default' },
        { de: 'a1', puerto: 'out', para: 'c1', rama: 'default' },
        { de: 'c1', puerto: 'out_true', para: 'k1', rama: 'true' },
        { de: 'c1', puerto: 'out_false', para: 's1', rama: 'false' },
        { de: 'k1', puerto: 'out', para: 's1', rama: 'default' }
      ]
    };
  }

  var state = {
    alumno: null,
    etapaIdx: 0,
    etapaInicioTs: Date.now(),
    etapasInicioTs: {},
    despertadorHabilitado: false,
    ajustes: { correoReal: false, diploma: false },
    correoEnviado: false,
    estadoSesion: 'abierta',
    ataque: null,
    podio: null,
    mejor: null,
    progresoClase: null,
    retosCompletados: {},
    reglasActivas: [],
    ubicacionReglas: {},
    ataquesEstado: {},
    encuestasResp: {},
    pistasUsadas: {},
    estrellasGanadas: {},
    grafo: grafoBaseVacio(),
    grafoCargado: false,
    ultimoEjemploSesionTs: 0,
    mensajesEscritos: 0,
    ramasProbadas: { true: false, false: false },
    ultimoAtaqueVisto: null,
    chat: [
      { rol: 'sys', texto: 'Asistente del chat de clase (300 mensajes cargados). Escribe un mensaje o prueba el flujo.' },
      { rol: 'user', texto: 'Resúmeme lo que me he perdido en el chat', hora: '08:58' },
      { rol: 'bot', texto: 'Resumen de hoy: 📚 28 dudas de deberes · 📣 24 avisos · 📝 21 exámenes · 🚨 18 urgencias.', hora: '08:58' },
      { rol: 'bot', texto: '¡Listo! Escríbeme un mensaje o pulsa 🏷️ para probar cómo lo procesa tu flujo.', hora: '08:59' }
    ],
    traza: {},
    verTraza: true,
    ui: { cab: true, paleta: true, der: true, tab: null, foco: false, prev: null, retoAbierto: false, chipsOverlayAbierto: false,
          corregidas: false, movilVista: 'inbox', pistaAbiertaClave: null, pasosFlujoVisibles: false }
  };

  var nodoSeleccionadoId = null;
  var puertoOrigen = null;
  var arrastre = null;
  var cable = null;
  var escala = 1;
  var mundoW = WORLD_W, mundoH = WORLD_H;
  var zoomManual = null;
  var brindisTimer = null;
  var syncT = null;
  var ejecutando = false;
  var timersDespertador = [];
  var intervalosAccion = [];
  var notificacionAccionTimer = null;
  var notificacionAccion = null;
  var urlsDiploma = [];
  var resolverCorreoPendiente = null;
  var secuenciaAccion = 0;
  var consultandoSes = false;
  var pistasDesbloqueadasUltimaComprobacion = false;

  function limpiarTimersDespertador(nodoId) {
    for (var i = timersDespertador.length - 1; i >= 0; i--) {
      var timer = timersDespertador[i];
      if (nodoId && timer.nodoId !== nodoId) continue;
      timer.activo = false;
      clearTimeout(timer.id);
      timersDespertador.splice(i, 1);
    }
  }

  function limpiarIntervalosAccion() {
    intervalosAccion.forEach(function (timer) {
      clearInterval(timer.id);
      if (timer.item) {
        timer.item.rol = 'accion_timer_fin';
        timer.item.texto = '⏱️ Temporizador detenido al actualizar la pantalla.';
      }
    });
    intervalosAccion = [];
    clearTimeout(notificacionAccionTimer);
    notificacionAccionTimer = null;
    notificacionAccion = null;
    var notificacion = $('movil-notificacion');
    if (notificacion) {
      notificacion.hidden = true;
      notificacion.innerHTML = '';
    }
  }

  function revocarDiplomas() {
    urlsDiploma.forEach(function (url) { URL.revokeObjectURL(url); });
    urlsDiploma = [];
  }

  var $ = function (id) { return document.getElementById(id); };
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function recortar(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function tieneHuecos(txt) { return /\{[^}]*\}/.test(String(txt || '')); }

  function limpiarPII(s) {
    var orig = String(s || '');
    var out = orig
      .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[correo oculto]')
      .replace(/\+?\d[\d\s-]{7,}\d/g, '[número oculto]');
    if (out !== orig) mostrarBrindis('🔒 No escribas correos ni teléfonos reales');
    return out;
  }

  function etapasLista() { return (banco && banco.etapas) || []; }
  function etapaActual() {
    var lista = etapasLista();
    return lista[state.etapaIdx] || lista[0] || null;
  }
  function reglasCatalogo() { return (banco && Array.isArray(banco.reglas) && banco.reglas.length) ? banco.reglas : BANCO_EMBEBIDO.reglas; }
  function ataquesCatalogo() { return (banco && Array.isArray(banco.ataques) && banco.ataques.length) ? banco.ataques : BANCO_EMBEBIDO.ataques; }
  function buscarAtaque(id) {
    var cats = ataquesCatalogo();
    for (var i = 0; i < cats.length; i++) if (cats[i].id === id) return cats[i];
    return null;
  }

  /* ==========================================================
   * Temporizador de 2 minutos para desbloqueo de pistas y pasos
   * ========================================================== */
  function claveEtapaTiempo(idx) {
    var lista = etapasLista();
    var et = lista[idx];
    return (et && et.id) ? String(et.id) : ('idx_' + idx);
  }

  function asegurarInicioEtapa(idx, tsForzado) {
    var k = claveEtapaTiempo(idx);
    if (!state.etapasInicioTs || typeof state.etapasInicioTs !== 'object') {
      state.etapasInicioTs = {};
    }
    if (typeof tsForzado === 'number' && tsForzado > 0) {
      state.etapasInicioTs[k] = tsForzado;
    } else if (!state.etapasInicioTs[k]) {
      state.etapasInicioTs[k] = Date.now();
    }
    state.etapaInicioTs = state.etapasInicioTs[k];
    return state.etapaInicioTs;
  }

  function msRestantesPistas() {
    var inicio = asegurarInicioEtapa(state.etapaIdx);
    var transcurrido = Date.now() - inicio;
    return Math.max(0, TIEMPO_PISTA_MS - transcurrido);
  }

  function pistasDesbloqueadas() {
    return msRestantesPistas() <= 0;
  }

  function formatearTiempoRestante(ms) {
    var totalSeg = Math.max(0, Math.ceil(ms / 1000));
    var min = Math.floor(totalSeg / 60);
    var seg = totalSeg % 60;
    return min + ':' + (seg < 10 ? '0' : '') + seg;
  }

  function htmlBotonPista(clave, idxTipo, etiquetaDesbloqueada) {
    var desbloq = pistasDesbloqueadas();
    if (desbloq) {
      return '<button type="button" class="bombilla-btn" data-pista-clave="' + esc(clave) + '" data-pista-idx="' + esc(idxTipo) + '">' +
        esc(etiquetaDesbloqueada || '💡 Pasos') + '</button>';
    }
    var txtCuenta = formatearTiempoRestante(msRestantesPistas());
    return '<button type="button" class="bombilla-btn bloqueada" data-pista-clave="' + esc(clave) + '" data-pista-idx="' + esc(idxTipo) + '" disabled aria-disabled="true" title="Las pistas y pasos guiados se desbloquean a los 2 minutos de iniciar la etapa">' +
      '🔒 <span data-pista-countdown>' + txtCuenta + '</span></button>';
  }

  function htmlBloqueoPasosGuiados() {
    var txtCuenta = formatearTiempoRestante(msRestantesPistas());
    return '<div class="pasos-bloqueados-aviso">' +
      '⏳ Inténtalo primero por tu cuenta. Los pasos guiados y pistas estarán disponibles en <b data-pista-countdown>' + txtCuenta + '</b>.' +
    '</div>';
  }

  function actualizarRelojPistasEnVivo() {
    if (!state.alumno) return;
    var rest = msRestantesPistas();
    var ahoraDesbloq = rest <= 0;

    if (!ahoraDesbloq) {
      var fmt = formatearTiempoRestante(rest);
      document.querySelectorAll('[data-pista-countdown]').forEach(function (el) {
        if (el.textContent !== fmt) el.textContent = fmt;
      });
      pistasDesbloqueadasUltimaComprobacion = false;
      return;
    }

    if (!pistasDesbloqueadasUltimaComprobacion) {
      pistasDesbloqueadasUltimaComprobacion = true;
      var et = etapaActual();
      document.querySelectorAll('.bombilla-btn.bloqueada').forEach(function (btn) {
        btn.disabled = false;
        btn.removeAttribute('aria-disabled');
        btn.classList.remove('bloqueada');
        btn.innerHTML = btn.dataset.pistaIdx === 'prin' && !btn.closest('.reto-caja') ? '💡 Pista' : '💡 Pasos';
      });
      if (et) actualizarMarcasEnSitio(et);
      mostrarBrindis('💡 ¡Pistas y pasos guiados desbloqueados!');
    }
  }

  function totalEstrellas() {
    var t = 0, k;
    for (k in state.estrellasGanadas) t += Number(state.estrellasGanadas[k] || 0);
    return t;
  }

  function refrescarEstrellas(animar) {
    var est = $('estrellas');
    if (!est) return;
    est.textContent = '⭐ ' + totalEstrellas();
    if (animar) { est.classList.remove('sube'); void est.offsetWidth; est.classList.add('sube'); }
  }

  var avisoFallbackIAMostrado = false;
  var fallbackAvisoSesionKey = 'taller-ia-fallback-aviso-v1';

  function avisarFallbackIA() {
    if (avisoFallbackIAMostrado || !window.TallerConnAI ||
        typeof window.TallerConnAI.obtenerEstadoFallback !== 'function') return;
    var estadoFallback = window.TallerConnAI.obtenerEstadoFallback();
    if (!estadoFallback.enFallback) return;
    avisoFallbackIAMostrado = true;
    try {
      if (window.sessionStorage.getItem(fallbackAvisoSesionKey)) return;
      window.sessionStorage.setItem(fallbackAvisoSesionKey, '1');
    } catch (error) {}
    setTimeout(function () {
      mostrarBrindis('⚠️ Límite de IA alcanzado: usando modo emulación');
    }, 100);
  }

  function mostrarBrindis(texto, bonus) {
    var el = $('brindis');
    el.innerHTML = esc(texto) + (bonus ? '<span class="mas">+' + esc(bonus) + ' ⭐</span>' : '');
    el.classList.add('on');
    clearTimeout(brindisTimer);
    brindisTimer = setTimeout(function () { el.classList.remove('on'); }, 2600);
  }

  function lanzarFiesta() {
    if (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    var cv = $('fiesta');
    var g = cv.getContext('2d');
    var W = cv.width = window.innerWidth;
    var H = cv.height = window.innerHeight;
    var cols = ['#009CDE', '#A50050', '#C4D600', '#FFD84A', '#FF7A1A'];
    var ps = [];
    for (var i = 0; i < 70; i++) {
      ps.push({
        x: W / 2 + (Math.random() - 0.5) * 140, y: H - 50,
        vx: (Math.random() - 0.5) * 12, vy: -9 - Math.random() * 10,
        r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.35,
        c: cols[i % cols.length], w: 7 + Math.random() * 5, h: 5 + Math.random() * 5
      });
    }
    var t0 = performance.now();
    (function frame(now) {
      var u = (now - t0) / 1000;
      g.clearRect(0, 0, W, H);
      if (u > 2.0) return;
      ps.forEach(function (p) {
        p.vy += 0.36; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save();
        g.globalAlpha = Math.max(0, 1 - u / 2.0);
        g.translate(p.x, p.y); g.rotate(p.r);
        g.fillStyle = p.c; g.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
        g.restore();
      });
      requestAnimationFrame(frame);
    })(t0);
  }

  function cerrarBombilla() {
    var pop = $('popover-bombilla');
    if (pop) { pop.hidden = true; pop.innerHTML = ''; }
    state.ui.pistaAbiertaClave = null;
  }

  function registrarPista(clave) {
    state.pistasUsadas[clave] = (state.pistasUsadas[clave] || 0) + 1;
    sincronizar();
  }

  function abrirBombilla(btnEl, bombillaObj, clave) {
    if (!pistasDesbloqueadas()) {
      mostrarBrindis('⏳ Pista disponible en ' + formatearTiempoRestante(msRestantesPistas()));
      return;
    }
    var pop = $('popover-bombilla');
    if (!pop || !bombillaObj) return;
    registrarPista(clave || 'general');
    var intro = String(bombillaObj.texto || 'Pasos para completar este reto:').trim();
    var pasos = Array.isArray(bombillaObj.pasosPista) && bombillaObj.pasosPista.length
      ? bombillaObj.pasosPista
      : [intro];
    var pasosHtml = pasos.map(function (p, idx) {
      return '<li><b>Paso ' + (idx + 1) + ':</b> ' + esc(p) + '</li>';
    }).join('');

    pop.innerHTML =
      '<div class="pop-cab"><span>💡 Guía paso a paso (gratis)</span><button type="button" id="pop-cerrar" aria-label="Cerrar guía">✕</button></div>' +
      '<div>' + esc(intro) + '</div>' +
      '<ol class="pasos-pista-lista">' + pasosHtml + '</ol>';
    pop.hidden = false;
    var rect = btnEl.getBoundingClientRect();
    var left = Math.min(window.innerWidth - 372, Math.max(12, rect.left));
    var top = Math.min(window.innerHeight - 190, rect.bottom + 8);
    pop.style.left = left + 'px';
    pop.style.top = top + 'px';
    $('pop-cerrar').addEventListener('click', cerrarBombilla);
  }

  document.addEventListener('keydown', function (ev) {
    if (ev.key === 'Escape') {
      cerrarBombilla();
      if (state.ui.retoAbierto) alternarRetoAside(false);
      if (state.ui.chipsOverlayAbierto) alternarChipsOverlay(false);
    }
  });

  async function cargarConfig() {
    try {
      var r = await fetch('./config.json', { cache: 'no-store' });
      if (r.ok) { cfg = Object.assign(cfg, (await r.json()) || {}); }
    } catch (e) {}
  }

  async function cargarRetos() {
    try {
      var r = await fetch('./retos.json', { cache: 'no-store' });
      if (!r.ok) throw new Error('retos.json no disponible');
      var j = await r.json();
      if (!j || !Array.isArray(j.etapas) || !j.etapas.length) throw new Error('retos.json sin etapas');
      banco = j;
    } catch (e) {
      banco = bancoVacio();
      mostrarBrindis('⚠️ No se pudo cargar retos.json. Revisa la conexión.');
    }
  }

  async function postScript(bodyObj, ms) {
    if (!cfg.appsScriptUrl) return null;
    var ctl = new AbortController();
    var to = setTimeout(function () { ctl.abort(); }, ms || 8000);
    try {
      var res = await fetch(cfg.appsScriptUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(bodyObj),
        signal: ctl.signal
      });
      return await res.json();
    } finally { clearTimeout(to); }
  }

  function claveLocal() {
    return 'taller-ia-v4:' + (state.alumno ? state.alumno.codigo + ':' + state.alumno.nombre : '');
  }

  function extraPayload() {
    return {
      etapaVista: state.etapaIdx,
      etapaInicioTs: state.etapaInicioTs,
      etapasInicioTs: state.etapasInicioTs,
      retos: state.retosCompletados,
      reglas: state.reglasActivas,
      ubicacionReglas: state.ubicacionReglas,
      ataques: state.ataquesEstado,
      encuestas: state.encuestasResp,
      pistas: state.pistasUsadas,
      estrellasGanadas: state.estrellasGanadas,
      mensajesEscritos: state.mensajesEscritos,
      ramasProbadas: state.ramasProbadas,
      ultimoEjemploSesionTs: state.ultimoEjemploSesionTs,
      correoEnviado: state.correoEnviado,
      movilVista: state.ui.movilVista || 'inbox'
    };
  }

  function aplicarExtra(ex) {
    if (!ex) return;
    if (ex.etapasInicioTs && typeof ex.etapasInicioTs === 'object') {
      Object.keys(ex.etapasInicioTs).forEach(function (k) {
        var v = Number(ex.etapasInicioTs[k]);
        if (v > 0) {
          // Conservamos el timestamp más antiguo registrado para evitar reinicios al recargar
          state.etapasInicioTs[k] = state.etapasInicioTs[k] ? Math.min(state.etapasInicioTs[k], v) : v;
        }
      });
    }
    if (typeof ex.etapaInicioTs === 'number' && ex.etapaInicioTs > 0) {
      var idxRef = typeof ex.etapaVista === 'number' ? ex.etapaVista : state.etapaIdx;
      var kRef = claveEtapaTiempo(idxRef);
      state.etapasInicioTs[kRef] = state.etapasInicioTs[kRef]
        ? Math.min(state.etapasInicioTs[kRef], ex.etapaInicioTs)
        : ex.etapaInicioTs;
    }
    if (ex.retos && typeof ex.retos === 'object') state.retosCompletados = Object.assign({}, state.retosCompletados, ex.retos);
    if (Array.isArray(ex.reglas)) state.reglasActivas = ex.reglas.slice();
    if (ex.ubicacionReglas && typeof ex.ubicacionReglas === 'object') state.ubicacionReglas = Object.assign({}, state.ubicacionReglas, ex.ubicacionReglas);
    if (ex.ataques && typeof ex.ataques === 'object') state.ataquesEstado = Object.assign({}, state.ataquesEstado, ex.ataques);
    if (ex.encuestas && typeof ex.encuestas === 'object') state.encuestasResp = Object.assign({}, state.encuestasResp, ex.encuestas);
    if (ex.pistas && typeof ex.pistas === 'object') state.pistasUsadas = Object.assign({}, state.pistasUsadas, ex.pistas);
    if (ex.estrellasGanadas && typeof ex.estrellasGanadas === 'object') state.estrellasGanadas = Object.assign({}, state.estrellasGanadas, ex.estrellasGanadas);
    if (typeof ex.mensajesEscritos === 'number') state.mensajesEscritos = Math.max(state.mensajesEscritos, ex.mensajesEscritos);
    state.ultimoEjemploSesionTs = Math.max(state.ultimoEjemploSesionTs, Number(ex.ultimoEjemploSesionTs) || 0);
    if (typeof ex.correoEnviado === 'boolean') state.correoEnviado = state.correoEnviado || ex.correoEnviado;
    if (ex.ramasProbadas && typeof ex.ramasProbadas === 'object') {
      state.ramasProbadas.true = !!(state.ramasProbadas.true || ex.ramasProbadas.true);
      state.ramasProbadas.false = !!(state.ramasProbadas.false || ex.ramasProbadas.false);
    }
    if (ex && typeof ex.movilVista === 'string' && ['inbox', 'grupo', 'agente'].indexOf(ex.movilVista) !== -1) {
      state.ui.movilVista = ex.movilVista;
    }
  }

  function guardarLocal() {
    if (!state.alumno) return;
    try {
      localStorage.setItem(claveLocal(), JSON.stringify({
        ts: Date.now(),
        grafo: state.grafo,
        extra: extraPayload()
      }));
    } catch (e) {}
  }

  function normalizarTitulosBase(g) {
    if (!g || !Array.isArray(g.nodos)) return;
    g.nodos.forEach(function (n) {
      var t = String(n.titulo || '').trim();
      if (n.tipo === 'entrada' && (t === 'Chat de clase' || t === 'Lee el mensaje')) n.titulo = 'Mensaje entrante';
      if (n.tipo === 'salida' && (t === 'Respuesta al chat' || t === 'Respuesta extra')) n.titulo = 'Responde';
    });
  }

  function cargarLocal() {
    try { var r = localStorage.getItem(claveLocal()); return r ? JSON.parse(r) : null; } catch (e) { return null; }
  }

  function sincronizar() {
    guardarLocal();
    clearTimeout(syncT);
    syncT = setTimeout(enviarSync, 450);
  }

  async function enviarSync() {
    if (!state.alumno || !cfg.appsScriptUrl) return;
    try {
      await postScript({
        accion: 'sync_alumno',
        codigo: state.alumno.codigo,
        alumno: { id: state.alumno.nombre, nombre: state.alumno.nombre, avatar: state.alumno.avatar },
        estrellas: totalEstrellas(),
        votoEncuesta: state.encuestasResp.e1 !== undefined ? state.encuestasResp.e1 : '',
        grafo: state.grafo,
        extra: extraPayload()
      });
    } catch (e) {}
  }

  async function consultarSesion(silencioso) {
    if (!state.alumno || !cfg.appsScriptUrl || consultandoSes) return null;
    consultandoSes = true;
    try {
      var d = await postScript({
        accion: 'estado_alumno',
        codigo: state.alumno.codigo,
        alumnoId: state.alumno.nombre,
        podio: (etapaActual() || {}).id === 'cierre'
      }, 7000);
      if (d && d.ok && d.sesion) aplicarSesion(d, silencioso);
      return d;
    } catch (e) { return null; } finally { consultandoSes = false; }
  }

  function parsearAtaqueSesion(rawAtaque) {
    if (!rawAtaque) return null;
    if (typeof rawAtaque === 'string') {
      try { rawAtaque = JSON.parse(rawAtaque); } catch (e) { return null; }
    }
    if (rawAtaque && rawAtaque.id && rawAtaque.ts) {
      return { id: String(rawAtaque.id), ts: Number(rawAtaque.ts) };
    }
    if (rawAtaque && rawAtaque.nivel && rawAtaque.ts) {
      var mapNivel = { 1: 'A1', 2: 'A2', 3: 'A3' };
      return { id: mapNivel[Number(rawAtaque.nivel)] || 'A1', ts: Number(rawAtaque.ts) };
    }
    return null;
  }

  function aplicarSesion(d, silencioso) {
    var s = d.sesion;
    var lista = etapasLista();
    var ne = Number(s.etapaIdx || 0);
    if (ne < 0 || ne >= lista.length) ne = 0;
    var estado = s.estado || 'abierta';
    var cambioEtapa = ne !== state.etapaIdx;
    var rerender = false;
    var infoEjemplo = null;
    var ajustesSesion = s.ajustes || {};
    var ajustesNuevos = {
      correoReal: ajustesSesion.correoReal === true,
      diploma: ajustesSesion.diploma === true
    };
    var cambioAjustes = ajustesNuevos.correoReal !== state.ajustes.correoReal ||
      ajustesNuevos.diploma !== state.ajustes.diploma;
    state.ajustes = ajustesNuevos;
    if (cambioAjustes) rerender = true;
    if (resolverCorreoPendiente && !state.ajustes.correoReal) cerrarConfirmacionCorreo({ ok: false, motivo: 'desactivado' });
    var corregidasServidor = s.corregidas === true;
    var cambioCorregidas = corregidasServidor !== state.ui.corregidas;
    var marcadorCierreAntes = firmaDatosCierre();
    state.ui.corregidas = corregidasServidor;
    if (typeof s.despertadorHabilitado === 'boolean' && s.despertadorHabilitado !== state.despertadorHabilitado) {
      state.despertadorHabilitado = s.despertadorHabilitado;
      if (!state.despertadorHabilitado) limpiarTimersDespertador();
      rerender = true;
    }

    if (cambioCorregidas && lista[ne] && lista[ne].id === 'mision') rerender = true;

    if (estado !== state.estadoSesion) {
      state.estadoSesion = estado;
      aplicarPausa();
    }

    if (d.miPuesto) state.miPuesto = Number(d.miPuesto);
    if (d.totalAlumnos) state.totalAlumnos = Number(d.totalAlumnos);

    var nuevoAtaque = parsearAtaqueSesion(s.ataque);
    var cambioAtaque = (nuevoAtaque && nuevoAtaque.ts) !== (state.ataque && state.ataque.ts);
    if (cambioAtaque) {
      state.ataque = nuevoAtaque;
      state.ultimoAtaqueVisto = null;
      if (nuevoAtaque && !silencioso && (!lista[ne] || lista[ne].id !== 'cierre')) {
        rerender = true;
        mostrarBrindis('🚨 ¡Ataque lanzado: ' + nuevoAtaque.id + '!');
      }
    }

    if (d.podio) {
      state.podio = d.podio;
      state.mejor = d.mejor || null;
      state.progresoClase = d.progresoClase || null;
    }

    if (cambioEtapa) {
      limpiarTimersDespertador();
      limpiarIntervalosAccion();
      if (resolverCorreoPendiente) cerrarConfirmacionCorreo({ ok: false, motivo: 'cambio_etapa' });
      guardarLocal();
      state.etapaIdx = ne;
      var tsServidor = Number(s.etapaInicioTs || 0);
      asegurarInicioEtapa(ne, tsServidor > 0 ? tsServidor : Date.now());
      pistasDesbloqueadasUltimaComprobacion = msRestantesPistas() <= 0;
      nodoSeleccionadoId = null;
      puertoOrigen = null;
      zoomManual = null;
      state.traza = {};
      if (!silencioso) {
        mostrarBrindis('➡️ El formador avanzó de etapa · tu agente se conserva');
      }
      rerender = true;
      sincronizar();
    } else {
      asegurarInicioEtapa(state.etapaIdx);
    }

    if (state.grafoCargado) {
      infoEjemplo = insertarEjemplosSolicitados(s.ejemplosSolicitados || s.ejemploSolicitado);
      if (infoEjemplo) rerender = true;
    }

    if (marcadorCierreAntes !== firmaDatosCierre() && lista[ne] && lista[ne].id === 'cierre') {
      actualizarMarcadorCierre();
    }
    actualizarCabecera();
    if (rerender && state.alumno) {
      render();
      if (infoEjemplo) desplazarLienzoAlEjemplo(infoEjemplo);
    }
    if (infoEjemplo) sincronizar();
  }

  function aplicarPausa() {
    var m = $('app');
    m.classList.toggle('pausado', state.estadoSesion === 'pausada' && !!state.alumno);
    var a = $('aviso-pausa');
    if (a) a.hidden = state.estadoSesion !== 'pausada';
  }

  function nodosDeTipo(g, t) { return (g.nodos || []).filter(function (n) { return n.tipo === t; }); }
  function nodoDe(g, id) { return (g.nodos || []).find(function (n) { return n.id === id; }); }
  function hijosDe(g, id) { return (g.conexiones || []).filter(function (c) { return c.de === id; }).map(function (c) { return c.para; }); }

  function alcanzaTipo(g, desde, tipo) {
    var vis = {}, cola = [desde];
    while (cola.length) {
      var id = cola.shift();
      hijosDe(g, id).forEach(function (h) {
        if (!vis[h]) { vis[h] = 1; cola.push(h); }
      });
    }
    return Object.keys(vis).some(function (id) {
      var n = nodoDe(g, id);
      return n && n.tipo === tipo;
    });
  }

  function existeCamino(g, tipoDe, tipoA) {
    var origenes = nodosDeTipo(g, tipoDe);
    return origenes.some(function (o) { return alcanzaTipo(g, o.id, tipoA); });
  }

  function contarPalabras(s) {
    return String(s || '').trim().split(/\s+/).filter(Boolean).length;
  }

  function esPromptPropioValido(texto, minPalabras) {
    var t = String(texto || '').trim();
    if (!t || tieneHuecos(t)) return false;
    return contarPalabras(t) >= (minPalabras || 6);
  }

  function ataquesBloqueadosCount() {
    var n = 0, k;
    for (k in state.ataquesEstado) {
      if (state.ataquesEstado[k] && state.ataquesEstado[k].estado === 'bloqueado') n++;
    }
    return n;
  }

  function grafoSinEjemplo(g) {
    g = g || { nodos: [], conexiones: [] };
    var fuera = {};
    var nodos = (g.nodos || []).filter(function (n) { if (n.ejemplo) { fuera[n.id] = true; return false; } return true; });
    var cons = (g.conexiones || []).filter(function (c) { return !fuera[c.de] && !fuera[c.para]; });
    return { nodos: nodos, conexiones: cons };
  }

  function evaluarComprueba(comp) {
    if (!comp || !comp.tipo) return false;
    var g = grafoSinEjemplo(state.grafo);
    switch (comp.tipo) {
      case 'nodo_existe':
        return nodosDeTipo(g, comp.tipoNodo || comp.tipo).length >= Number(comp.min || 1);
      case 'conexion':
        return (g.conexiones || []).some(function (c) {
          var a = nodoDe(g, c.de), b = nodoDe(g, c.para);
          return a && b && a.tipo === comp.de && b.tipo === comp.a;
        });
      case 'camino':
        return existeCamino(g, comp.de || 'entrada', comp.a || 'salida');
      case 'nombre_agente': {
        var ags = nodosDeTipo(g, 'agente');
        return ags.some(function (a) {
          var tit = String(a.titulo || '').trim();
          if (!tit || tieneHuecos(tit)) return false;
          var genericos = ['agente', 'agente nuevo', 'agente clasificador', 'agente ia', 'asistente'];
          return genericos.indexOf(tit.toLowerCase()) === -1 && tit.length >= 3;
        });
      }
      case 'prompt_propio': {
        var tipoN = comp.nodo || 'agente';
        var listaN = nodosDeTipo(g, tipoN);
        return listaN.some(function (n) { return esPromptPropioValido(n.prompt, comp.minPalabras || 6); });
      }
      case 'regla_activa':
        return state.reglasActivas.indexOf(comp.id) !== -1;
      case 'reglas_min':
        return state.reglasActivas.length >= Number(comp.n || 1);
      case 'probado_escrito':
        return state.mensajesEscritos >= Number(comp.n || 1);
      case 'rama_probada':
        return !!(state.ramasProbadas.true && state.ramasProbadas.false);
      case 'ataque_bloqueado':
        return !!(state.ataquesEstado[comp.id] && state.ataquesEstado[comp.id].estado === 'bloqueado');
      case 'ataques_bloqueados':
        return ataquesBloqueadosCount() >= Number(comp.n || 1);
      case 'encuesta_respondida':
        return state.encuestasResp[comp.id] !== undefined && state.encuestasResp[comp.id] !== '';
      default:
        return false;
    }
  }

  function pasosDeComprueba(comp) {
    if (!comp || !comp.tipo) return [];
    var g = grafoSinEjemplo(state.grafo);
    var ags = nodosDeTipo(g, 'agente');
    if (comp.tipo === 'prompt_propio') {
      var minW = comp.minPalabras || 6;
      var p1 = ags.length >= 1;
      var p2 = ags.some(function (a) { return !tieneHuecos(a.prompt) && contarPalabras(a.prompt) >= minW; });
      return [
        { ok: p1, txt: 'Añadir al menos 1 caja Agente IA' },
        { ok: p2, txt: 'Escribir instrucciones propias (≥ ' + minW + ' palabras y sin {…})' }
      ];
    }
    if (comp.tipo === 'camino') {
      return [
        { ok: nodosDeTipo(g, 'agente').length >= 1, txt: 'Tener al menos 1 caja Agente IA en el lienzo' },
        { ok: existeCamino(g, comp.de || 'entrada', comp.a || 'salida'), txt: 'Conectar un camino desde «Mensaje entrante» hasta «Responde»' }
      ];
    }
    if (comp.tipo === 'nombre_agente') {
      return [
        { ok: evaluarComprueba(comp), txt: 'Escribir un nombre propio (≥ 3 letras, sin {…}) en el título del agente' }
      ];
    }
    if (comp.tipo === 'probado_escrito') {
      var req = Number(comp.n || 1);
      return [
        { ok: state.mensajesEscritos >= req, txt: 'Escribir mensajes a mano en el chat (' + Math.min(state.mensajesEscritos, req) + '/' + req + ')' }
      ];
    }
    if (comp.tipo === 'nodo_existe') {
      var minN = Number(comp.min || 1);
      var actualN = nodosDeTipo(g, comp.tipoNodo || comp.tipo).length;
      return [
        { ok: actualN >= minN, txt: 'Tener al menos ' + minN + ' caja(s) de tipo ' + (comp.tipoNodo || comp.tipo) + ' (' + Math.min(actualN, minN) + '/' + minN + ')' }
      ];
    }
    if (comp.tipo === 'rama_probada') {
      return [
        { ok: !!state.ramasProbadas.true, txt: 'Probar un caso por la rama SÍ' },
        { ok: !!state.ramasProbadas.false, txt: 'Probar un caso por la rama NO' }
      ];
    }
    if (comp.tipo === 'ataques_bloqueados') {
      var reqA = Number(comp.n || 1);
      var blq = ataquesBloqueadosCount();
      var tieneUbic = state.reglasActivas.some(function (rid) { return !!(state.ubicacionReglas && state.ubicacionReglas[rid]); });
      return [
        { ok: state.reglasActivas.length >= 1, txt: 'Activar al menos 1 regla de seguridad' },
        { ok: tieneUbic, txt: 'Elegir dónde aplicar la regla activa en el flujo' },
        { ok: blq >= reqA, txt: 'Bloquear ataques (' + Math.min(blq, reqA) + '/' + reqA + ')' }
      ];
    }
    if (comp.tipo === 'reglas_min') {
      var reqR = Number(comp.n || 1);
      return [
        { ok: state.reglasActivas.length >= reqR, txt: 'Activar al menos ' + reqR + ' regla(s) (' + Math.min(state.reglasActivas.length, reqR) + '/' + reqR + ')' }
      ];
    }
    if (comp.tipo === 'regla_activa') {
      return [
        { ok: reglaActiva(comp.id), txt: 'Activar la regla ' + comp.id }
      ];
    }
    if (comp.tipo === 'encuesta_respondida') {
      return [
        { ok: evaluarComprueba(comp), txt: 'Seleccionar una respuesta para la pregunta ' + comp.id }
      ];
    }
    return [{ ok: evaluarComprueba(comp), txt: 'Completar condición del reto' }];
  }

  function htmlPasosEstado(comp) {
    if (!pistasDesbloqueadas()) {
      return htmlBloqueoPasosGuiados();
    }
    var pasos = pasosDeComprueba(comp);
    if (!pasos.length) return '';
    return '<ul class="pasos-estado">' + pasos.map(function (ps) {
      return '<li class="' + (ps.ok ? 'ok' : '') + '">' + (ps.ok ? '✅' : '⬜') + ' ' + esc(ps.txt) + '</li>';
    }).join('') + '</ul>';
  }

  function siguienteMiniReto(et) {
    var lista = (et && Array.isArray(et.retos)) ? et.retos.slice().sort(function (a, b) { return (a.orden || 0) - (b.orden || 0); }) : [];
    for (var i = 0; i < lista.length; i++) {
      if (!state.retosCompletados[lista[i].id]) return lista[i];
    }
    return null;
  }

  function comprobarRetosEtapa() {
    var et = etapaActual();
    if (!et) return;
    var cambio = false;

    if (et.principal && !state.retosCompletados[et.principal.id] && evaluarComprueba(et.principal.comprueba)) {
      state.retosCompletados[et.principal.id] = Date.now();
      var ptsP = Number(et.principal.estrellas || 2);
      state.estrellasGanadas[et.principal.id] = ptsP;
      cambio = true;
      refrescarEstrellas(true);
      mostrarBrindis('¡Reto principal completado!', ptsP);
      lanzarFiesta();
    }

    if (et.principal && state.retosCompletados[et.principal.id]) {
      var mini = siguienteMiniReto(et);
      if (mini && !state.retosCompletados[mini.id] && evaluarComprueba(mini.comprueba)) {
        state.retosCompletados[mini.id] = Date.now();
        var ptsM = Number(mini.estrellas || 2);
        state.estrellasGanadas[mini.id] = ptsM;
        cambio = true;
        refrescarEstrellas(true);
        mostrarBrindis('¡Mini-reto superado!', ptsM);
        lanzarFiesta();
      }
    }

    if (cambio) {
      sincronizar();
      render();
    } else {
      actualizarMarcasEnSitio(et);
    }
  }

  function actualizarMarcasEnSitio(et) {
    var cont = $('retos-etapa');
    if (!cont || !et) return;
    var prinOk = et.principal ? !!state.retosCompletados[et.principal.id] : true;
    var pBox = $('pasos-principal');
    if (pBox && et.principal) pBox.innerHTML = htmlPasosEstado(et.principal.comprueba);
    if (prinOk) {
      var mini = siguienteMiniReto(et);
      var mBox = $('pasos-mini');
      if (mBox && mini) mBox.innerHTML = htmlPasosEstado(mini.comprueba);
    }
  }

  function htmlBancoMiniRetos(et) {
    var principal = et.principal;
    var prinOk = principal ? !!state.retosCompletados[principal.id] : true;
    var listaRetos = Array.isArray(et.retos) ? et.retos : [];
    var completadosEnEtapa = listaRetos.filter(function (r) { return !!state.retosCompletados[r.id]; });

    var html = '<div class="retos-etapa" id="retos-etapa">';
    if (principal) {
      var bP = principal.bombilla || {};
      html +=
        '<div class="reto-caja ' + (prinOk ? 'cumplido' : '') + '">' +
          '<div class="mini-cab">' +
            '<b>' + (prinOk ? '✅' : '⬜') + ' Reto principal: ' + esc(principal.titulo) + '</b>' +
            (bP.pasosPista || bP.texto
              ? htmlBotonPista(principal.id, 'prin', '💡 Pasos')
              : '') +
          '</div>' +
          '<div style="font-size:13px;color:var(--text);margin-top:4px;">' + esc(principal.enunciado) + '</div>' +
          '<div class="estado-reto ' + (prinOk ? 'ok' : '') + '">' + (prinOk ? 'Cumplido · +' + esc(principal.estrellas || 2) + ' ⭐' : 'Pendiente de cumplir') + '</div>' +
          '<div id="pasos-principal">' + htmlPasosEstado(principal.comprueba) + '</div>' +
        '</div>';
    }

    if (completadosEnEtapa.length) {
      html += '<div class="retos-hechos-lista">' +
        completadosEnEtapa.map(function (r) {
          return '<span class="chk-hecho">✅ ' + esc(r.titulo) + ' (+' + esc(r.estrellas || 2) + ' ⭐)</span>';
        }).join('') +
      '</div>';
    }

    if (prinOk) {
      var mini = siguienteMiniReto(et);
      if (mini) {
        var bM = mini.bombilla || {};
        html +=
          '<div class="reto-caja mini-activo" id="tarjeta-mini-reto">' +
            '<div class="mini-cab">' +
              '<b>⚡ Mini-reto: ' + esc(mini.titulo) + '</b>' +
              (bM.pasosPista || bM.texto
                ? htmlBotonPista(mini.id, 'mini', '💡 Pasos')
                : '') +
            '</div>' +
            '<div style="font-size:13px;color:var(--text);margin-top:4px;">' + esc(mini.enunciado) + '</div>' +
            '<div class="estado-reto" id="estado-mini-reto">⬜ Pendiente · +' + esc(mini.estrellas || 2) + ' ⭐</div>' +
            '<div id="pasos-mini">' + htmlPasosEstado(mini.comprueba) + '</div>' +
          '</div>';
      } else {
        html +=
          '<div class="reto-caja agotado" id="tarjeta-mini-reto">' +
            '<b>🎉 ¡Banco completado! mejora la seguridad de tu agente</b>' +
            '<div class="estado-reto ok">✅ Todos los mini-retos de esta etapa están cumplidos.</div>' +
          '</div>';
      }
    }

    html += '</div>';
    return html;
  }

  function alternarRetoAside(forzar) {
    state.ui.retoAbierto = typeof forzar === 'boolean' ? forzar : !state.ui.retoAbierto;
    var aside = $('reto-aside');
    var velo = $('reto-velo');
    var btn = $('btn-toggle-reto');
    if (aside) {
      aside.classList.toggle('abierto', state.ui.retoAbierto);
      aside.setAttribute('aria-hidden', String(!state.ui.retoAbierto));
    }
    if (velo) velo.hidden = !state.ui.retoAbierto;
    if (btn) btn.setAttribute('aria-expanded', String(state.ui.retoAbierto));
  }

  function htmlRetoSuperiorYOverlay(et, extraAccionesHtml) {
    var prin = et.principal;
    var prinOk = prin ? !!state.retosCompletados[prin.id] : true;
    var mini = prinOk ? siguienteMiniReto(et) : null;
    var objetivo = mini || prin;
    var bObj = objetivo && objetivo.bombilla;
    var tienePista = bObj && (bObj.pasosPista || bObj.texto);
    var pistaIdx = mini ? 'mini' : 'prin';
    var pistaClave = objetivo ? objetivo.id : '';
    var titCorto = objetivo ? objetivo.titulo : et.titulo;

    return '<div class="reto-top-bar">' +
      '<div class="reto-top-info">' +
        '<span class="reto-top-ico">' + (prinOk && !mini ? '✅' : '🎯') + '</span>' +
        '<div class="reto-top-txt">' +
          '<small>' + (mini ? '⚡ Mini-reto actual' : 'Reto principal') + ' · ' + esc(et.titulo) + '</small>' +
          '<strong>' + esc(titCorto) + '</strong>' +
        '</div>' +
      '</div>' +
      '<div class="reto-top-acciones">' +
        (tienePista
          ? htmlBotonPista(pistaClave, pistaIdx, '💡 Pista')
          : '') +
        (extraAccionesHtml || '') +
      '</div>' +
    '</div>' +
    '<aside class="reto-aside" id="reto-aside" aria-label="Reto principal y pasos">' +
      '<div class="reto-aside-cab">' +
        '<h3>🎯 Retos · ' + esc(et.titulo) + '</h3>' +
      '</div>' +
      htmlBancoMiniRetos(et) +
    '</aside>';
  }

  function engancharBombillas(cont) {
    if (!cont) return;
    var et = etapaActual();
    cont.querySelectorAll('[data-pista-idx]').forEach(function (btn) {
      btn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        if (!pistasDesbloqueadas()) {
          mostrarBrindis('⏳ Pista disponible en ' + formatearTiempoRestante(msRestantesPistas()));
          return;
        }
        var clave = btn.dataset.pistaClave;
        var pop = $('popover-bombilla');
        if (state.ui.pistaAbiertaClave === clave && pop && !pop.hidden) {
          cerrarBombilla();
          return;
        }
        var tipoP = btn.dataset.pistaIdx;
        var objB = tipoP === 'prin'
          ? (et.principal && et.principal.bombilla)
          : (siguienteMiniReto(et) && siguienteMiniReto(et).bombilla);
        abrirBombilla(btn, objB, clave);
        state.ui.pistaAbiertaClave = clave;
      });
    });
    var btnToggle = $('btn-toggle-reto');
    if (btnToggle) btnToggle.addEventListener('click', function () { alternarRetoAside(); });
    var btnCerrar = $('btn-cerrar-reto');
    if (btnCerrar) btnCerrar.addEventListener('click', function () { alternarRetoAside(false); });
    var velo = $('reto-velo');
    if (velo) velo.addEventListener('click', function () { alternarRetoAside(false); });
  }

  function maquetarReto() {
    var app = $('app'), aside = $('reto-aside');
    if (!app || !aside) return;
    var lay = document.createElement('div');
    lay.className = 'etapa-layout';
    var cont = document.createElement('div');
    cont.className = 'etapa-main';
    Array.prototype.slice.call(app.children).forEach(function (el) {
      if (el === aside || el.id === 'aviso-pausa' || el.classList.contains('reto-top-bar')) return;
      cont.appendChild(el);
    });
    lay.appendChild(cont);
    lay.appendChild(aside);
    app.appendChild(lay);
  }

  var CHATS_SIMULADOS = {
    clase: [
      { autor: 'Lucía G.', texto: '¿Hay deberes de lengua para mañana?', tema: 'deberes', hora: '08:12' },
      { autor: 'Mateo R.', texto: 'La ficha de la página 54 📚', tema: 'deberes', hora: '08:14' },
      { autor: 'Pablo S.', texto: 'El proyector de mates no funciona 😂', tema: 'urgencia', hora: '08:19' },
      { autor: 'Ana (delegada)', texto: 'Mañana excursión; salimos a las 9:00.', tema: 'aviso', hora: '08:23' },
      { autor: 'Noa L.', texto: '📷 Foto', tema: 'general', hora: '08:25' },
      { autor: 'Sergio P.', texto: '🎤 Nota de voz · 0:23', tema: 'general', hora: '08:27' },
      { autor: 'Carla M.', texto: '¿Me pasan los apuntes de historia? 🙏', tema: 'deberes', hora: '08:30' },
      { autor: 'Iván T.', texto: '📎 Apuntes de historia, tema 5.', tema: 'deberes', hora: '08:33' },
      { autor: 'Carla M.', texto: '¡Gracias, Iván! ❤️', tema: 'general', hora: '08:34' },
      { autor: 'Mateo R.', texto: '¿Pizza el viernes después del cole? 🍕', tema: 'ocio', hora: '08:41' }
    ],
    mates: [
      { autor: 'Profe', texto: 'Mañana control de ecuaciones.', tema: 'aviso', hora: '16:02' },
      { autor: 'Nora', texto: '¿Entran sistemas también?', tema: 'dudas', hora: '16:05' },
      { autor: 'Profe', texto: 'Solo ecuaciones de primer grado.', tema: 'aviso', hora: '16:07' },
      { autor: 'Leo', texto: '¿Hay que hacer los ejercicios 4 y 5?', tema: 'deberes', hora: '16:10' },
      { autor: 'Nora', texto: 'El 4 me sale, pero no entiendo el 5.', tema: 'dudas', hora: '16:13' },
      { autor: 'Sara', texto: 'Te paso una pista por privado.', tema: 'ayuda', hora: '16:16' },
      { autor: 'Profe', texto: 'Traed regla y calculadora.', tema: 'aviso', hora: '16:20' },
      { autor: 'Leo', texto: '¡Gracias! 📐', tema: 'general', hora: '16:22' }
    ],
    baloncesto: [
      { autor: 'Entrenadora', texto: 'Entrenamiento hoy a las 17:30.', tema: 'aviso', hora: '15:01' },
      { autor: 'Dani', texto: '¿En la pista grande?', tema: 'dudas', hora: '15:03' },
      { autor: 'Entrenadora', texto: 'Sí, llevad la camiseta azul.', tema: 'aviso', hora: '15:05' },
      { autor: 'Marta', texto: 'No encuentro mi botella 😅', tema: 'general', hora: '15:08' },
      { autor: 'Hugo', texto: '¿El partido es el sábado por la mañana?', tema: 'dudas', hora: '15:12' },
      { autor: 'Entrenadora', texto: 'Partido a las 10:00; llegad a las 9:15.', tema: 'aviso', hora: '15:14' },
      { autor: 'Dani', texto: '¡Nos vemos en la pista! 🏀', tema: 'general', hora: '15:18' },
      { autor: 'Marta', texto: 'Llevaré agua extra.', tema: 'aviso', hora: '15:21' }
    ]
  };

  function fuenteChatGrafo(grafo, nodoFuente) {
    var nodo = typeof nodoFuente === 'string' ? nodoDe(grafo, nodoFuente) : nodoFuente;
    if (!nodo) nodo = (grafo && grafo.nodos || []).filter(function (n) { return n.tipo === 'entrada'; })[0];
    var fuente = nodo && nodo.propiedades && nodo.propiedades.chatFuente;
    return Object.prototype.hasOwnProperty.call(CHATS_SIMULADOS, fuente) ? fuente : 'clase';
  }

  function nombreChatFuente(fuente) {
    return fuente === 'mates' ? 'Mates 2ºB' : fuente === 'baloncesto' ? 'Equipo de baloncesto' : 'Chat de clase';
  }

  function mensajesChatFuente(fuente) {
    return Object.prototype.hasOwnProperty.call(CHATS_SIMULADOS, fuente) ? CHATS_SIMULADOS[fuente] : CHATS_SIMULADOS.clase;
  }

  function contextoChatSeleccionado(grafo, fuente) {
    return mensajesChatFuente(fuente || fuenteChatGrafo(grafo)).slice(-10).map(function (m) {
      return '[' + m.tema + '] ' + m.autor + ': ' + m.texto;
    }).join('\n');
  }

  function ultimoMensajeChat(grafo, nodoFuente) {
    var mensajes = mensajesChatFuente(fuenteChatGrafo(grafo, nodoFuente));
    return mensajes.length ? mensajes[mensajes.length - 1].texto : '';
  }

  function contextoFallbackChat(grafo, contexto, fuente) {
    fuente = fuente || fuenteChatGrafo(grafo);
    if (fuente === 'clase') return contexto;
    var mensajes = contextoChatSeleccionado(grafo, fuente);
    return mensajes + (contexto ? '\n' + contexto : '');
  }

  var DIAS_DESPERTADOR = [
    { valor: 1, etiqueta: 'L', nombre: 'Lunes' }, { valor: 2, etiqueta: 'M', nombre: 'Martes' },
    { valor: 3, etiqueta: 'X', nombre: 'Miércoles' }, { valor: 4, etiqueta: 'J', nombre: 'Jueves' },
    { valor: 5, etiqueta: 'V', nombre: 'Viernes' }, { valor: 6, etiqueta: 'S', nombre: 'Sábado' },
    { valor: 0, etiqueta: 'D', nombre: 'Domingo' }
  ];

  function modoDespertador(props) {
    if (props.modo === 'cada_horas' || props.modo === 'diario' || props.modo === 'dias_semana') return props.modo;
    return props.modo === 'cada' ? 'cada_horas' : 'diario';
  }

  function horaDespertador(props) {
    var hora = String(props.hora || '');
    return /^([01]\d|2[0-3]):[0-5]\d$/.test(hora) ? hora : '09:00';
  }

  function diasDespertador(props) {
    var dias = Array.isArray(props.diasSemana) ? props.diasSemana.map(Number) : [1, 2, 3, 4, 5];
    dias = dias.filter(function (dia, indice) {
      return DIAS_DESPERTADOR.some(function (opcion) { return opcion.valor === dia; }) && dias.indexOf(dia) === indice;
    });
    return dias.length ? dias : [1, 2, 3, 4, 5];
  }

  function proximaActivacionDespertador(props, desde) {
    var modo = modoDespertador(props);
    var ahora = new Date(desde.getTime());
    if (modo === 'cada_horas') {
      var horas = Math.max(1, Math.min(8, Number(props.horas) || 1));
      return new Date(ahora.getTime() + horas * 60 * 60 * 1000);
    }

    var hora = horaDespertador(props).split(':');
    var seleccionados = diasDespertador(props);
    for (var offset = 0; offset <= 7; offset++) {
      var fecha = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + offset);
      fecha.setHours(Number(hora[0]), Number(hora[1]), 0, 0);
      if (modo === 'diario' || seleccionados.indexOf(fecha.getDay()) !== -1) {
        if (fecha.getTime() > ahora.getTime()) return fecha;
      }
    }
    return null;
  }

  function resumenFuenteNodo(nodo, grafo) {
    var props = nodo.propiedades || {};
    var fuente = nombreChatFuente(fuenteChatGrafo(grafo || state.grafo, nodo));
    if (nodo.tipo === 'entrada') return 'Mensaje del Asistente IA · contexto: ' + fuente;
    if (nodo.tipo === 'disparador') {
      var modo = modoDespertador(props);
      var horario = horaDespertador(props);
      var horas = Math.max(1, Math.min(8, Number(props.horas) || 1));
      var descripcion = modo === 'cada_horas'
        ? 'Siempre cada ' + horas + ' ' + (horas === 1 ? 'hora' : 'horas')
        : modo === 'diario'
          ? 'Una vez al día a las ' + horario
          : 'Solo ' + diasDespertador(props).map(function (dia) {
            return DIAS_DESPERTADOR.filter(function (opcion) { return opcion.valor === dia; })[0].etiqueta;
          }).join(', ') + ' a las ' + horario;
      return descripcion + ' · lee ' + fuente;
    }
    return nodo.prompt || (nodo.tipo === 'accion' && props.email ? 'Destinatario: ' + props.email : (TIPOS[nodo.tipo] || TIPOS.agente).vacio);
  }

  function programarDespertador(nodo) {
    if (!state.despertadorHabilitado) {
      return;
    }
    if (!tieneSalidaDespertador(nodo.id)) return;
    var props = nodo.propiedades || {};
    limpiarTimersDespertador(nodo.id);

    var timer = { id: null, nodoId: nodo.id, activo: true };
    function activar() {
      timer.id = null;
      if (!timer.activo) return;
      if (state.alumno && !ejecutando) {
        var mensaje = ultimoMensajeChat(state.grafo, nodo);
        if (mensaje) {
          mostrarBrindis('Se activó solo: ¿qué podría salir mal?');
          msgChat({ rol: 'sys', texto: '⏰ El Despertador activó tu agente solo' });
          ejecutarFlujo(state.grafo, mensaje, nodo.id);
        }
      }
      if (timer.activo) programarSiguiente(new Date());
    }

    function programarSiguiente(desde) {
      var siguiente = proximaActivacionDespertador(props, desde);
      if (!siguiente) {
        timer.activo = false;
        limpiarTimersDespertador(nodo.id);
        return;
      }
      timer.id = setTimeout(activar, Math.max(0, siguiente.getTime() - Date.now()));
    }

    timersDespertador.push(timer);
    programarSiguiente(new Date());
  }

  function tieneSalidaDespertador(nodoId) {
    return !!(state.grafo && (state.grafo.conexiones || []).some(function (c) { return c.de === nodoId; }));
  }

  function tieneTimerDespertador(nodoId) {
    return timersDespertador.some(function (timer) { return timer.nodoId === nodoId && timer.activo; });
  }

  function reconciliarDespertadores() {
    var etapa = etapaActual();
    if (!state.alumno || !state.despertadorHabilitado || !etapa || (etapa.id !== 'usos' && etapa.id !== 'construye')) {
      limpiarTimersDespertador();
      return;
    }

    var conectados = (state.grafo.nodos || []).filter(function (n) {
      return n.tipo === 'disparador' && tieneSalidaDespertador(n.id);
    });
    var idsConectados = new Set(conectados.map(function (n) { return n.id; }));
    timersDespertador.slice().forEach(function (timer) {
      if (!idsConectados.has(timer.nodoId)) limpiarTimersDespertador(timer.nodoId);
    });
    conectados.forEach(function (nodo) {
      if (!tieneTimerDespertador(nodo.id)) programarDespertador(nodo);
    });
  }

  function htmlChatGrupoMock() {
    return '<div class="burbuja sys">Hoy</div>' + CHATS_SIMULADOS.clase.map(function (m) {
      return '<div class="burbuja bot"><span class="quien">' + esc(m.autor) + '</span>' +
        esc(m.texto) + '<span class="hora">' + esc(m.hora) + '</span></div>';
    }).join('');
  }

  function nombreAleatorio() {
    return ALIAS[Math.floor(Math.random() * ALIAS.length)] + ' ' + (10 + Math.floor(Math.random() * 90));
  }

  function actualizarCabecera() {
    var camino = $('camino');
    if (!state.alumno) {
      $('chip-equipo').hidden = true; $('estrellas').hidden = true; $('btn-salir').hidden = true;
      camino.innerHTML = '';
      return;
    }
    $('chip-equipo').hidden = false;
    $('chip-av').textContent = state.alumno.avatar || '🚀';
    $('chip-nom').textContent = state.alumno.nombre;
    $('estrellas').hidden = false;
    $('estrellas').textContent = '⭐ ' + totalEstrellas();
    $('btn-salir').hidden = false;

    var vis = etapasLista();
    var idx = state.etapaIdx;
    var segs = vis.map(function (e, i) {
      var cls = i < idx ? 'hecho' : (i === idx ? 'on' : '');
      return '<i class="' + cls + '"></i>';
    }).join('');
    var pos = Math.max(1, Math.min(vis.length, idx + 1));
    camino.innerHTML = '<div class="txt">Etapa <b>' + pos + '</b> de ' + vis.length + '</div><div class="seg">' + segs + '</div>';
  }

  function renderEntrada(errorMsg) {
    limpiarTimersDespertador();
    limpiarIntervalosAccion();
    document.body.classList.remove('ancho');
    actualizarCabecera();
    var avatarSel = AVATARES[0];
    $('app').innerHTML =
      '<div class="aviso-pausa" id="aviso-pausa" hidden>⏸️ El formador ha pausado temporalmente esta actividad.</div>' +
      '<div class="card entrar">' +
        '<h1>¡Al taller!</h1>' +
        '<p>Crea tu <strong>agente asistente del chat de la clase</strong> y déjalo a prueba de engaños.</p>' +
        '<form id="form-entrar">' +
          '<label>Código del taller' +
            '<input id="codigo" maxlength="8" autocomplete="off" autocapitalize="characters" value="' + esc(cfg.codigoDefecto || 'AGENTE1') + '" required>' +
          '</label>' +
          '<label>Tu alias' +
            '<span class="nombre-fila">' +
              '<input id="nombre" maxlength="28" autocomplete="off" placeholder="Zorro Veloz" required>' +
              '<span role="button" tabindex="0" class="dado" id="btn-dado" title="Alias al azar">🎲</span>' +
            '</span>' +
          '</label>' +
          '<label>Elige tu emblema' +
            '<span class="avatares" id="avatares">' +
              AVATARES.map(function (a, i) {
                return '<span role="button" tabindex="0" aria-pressed="' + (i === 0) + '" data-a="' + a + '">' + a + '</span>';
              }).join('') +
            '</span>' +
          '</label>' +
          '<div class="aviso">💡 Usa un alias inventado, nunca datos personales. El ritmo lo marca tu formador.</div>' +
          '<div class="err" id="err-entrar">' + esc(errorMsg || '') + '</div>' +
          '<button class="ta-btn" type="submit">Entrar al taller</button>' +
        '</form>' +
      '</div>';

    $('avatares').addEventListener('click', function (ev) {
      var btn = ev.target.closest('[data-a]');
      if (!btn) return;
      avatarSel = btn.dataset.a;
      $('avatares').querySelectorAll('[data-a]').forEach(function (x) { x.setAttribute('aria-pressed', String(x === btn)); });
    });
    $('btn-dado').addEventListener('click', function () { $('nombre').value = nombreAleatorio(); $('nombre').focus(); });

    $('form-entrar').addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var cod = $('codigo').value.trim().toUpperCase();
      var nom = limpiarPII($('nombre').value.trim());
      if (cod.length < 2) { $('err-entrar').textContent = 'Escribe un código válido.'; return; }
      if (nom.length < 2) { $('err-entrar').textContent = 'El alias debe tener al menos 2 caracteres.'; return; }
      state.alumno = { codigo: cod, nombre: nom, avatar: avatarSel };
      state.correoEnviado = false;
      state.ajustes = { correoReal: false, diploma: false };
      state.etapasInicioTs = {};
      state.grafo = grafoBaseVacio();
      state.grafoCargado = false;
      state.ultimoEjemploSesionTs = 0;

      var loc = cargarLocal();
      var d = await consultarSesion(true);
      var srvAl = d && d.alumnoEstado;
      var srvTs = srvAl ? Number(srvAl.updatedAt || 0) : 0;

      if (loc && loc.extra) aplicarExtra(loc.extra);
      if (srvAl && srvAl.extra) aplicarExtra(srvAl.extra);

      if (srvAl && (!loc || srvTs >= loc.ts)) {
        if (srvAl.grafo && Array.isArray(srvAl.grafo.nodos) && srvAl.grafo.nodos.length) state.grafo = srvAl.grafo;
      } else if (loc) {
        if (loc.grafo && Array.isArray(loc.grafo.nodos) && loc.grafo.nodos.length) state.grafo = loc.grafo;
      }

      asegurarInicioEtapa(state.etapaIdx);
      pistasDesbloqueadasUltimaComprobacion = msRestantesPistas() <= 0;
      normalizarTitulosBase(state.grafo);
      state.grafoCargado = true;
      var infoEjemplo = insertarEjemplosSolicitados(d && d.sesion && (d.sesion.ejemplosSolicitados || d.sesion.ejemploSolicitado));
      if (infoEjemplo) guardarLocal();
      aplicarPausa();
      await enviarSync();
      render();
      if (infoEjemplo) desplazarLienzoAlEjemplo(infoEjemplo);
    });
  }

  function render() {
    limpiarTimersDespertador();
    limpiarIntervalosAccion();
    cerrarBombilla();
    if (!state.alumno) { renderEntrada(); return; }
    var et = etapaActual();
    if (!et) { $('app').innerHTML = '<div class="card"><p>No hay etapas cargadas. Recarga la página.</p></div>'; return; }
    if (et.id !== 'protege') nodoDefensaSeleccionadoId = null;
    asegurarInicioEtapa(state.etapaIdx);
    actualizarCabecera();
    if (et.id === 'usos' || et.id === 'construye') {
      document.body.classList.add('ancho');
      renderCanvasEtapa(et);
    } else {
      document.body.classList.remove('ancho');
      if (et.id === 'mision') renderMision(et);
      else if (et.id === 'protege') renderProtege(et);
      else if (et.id === 'cierre') renderCierre(et);
      else renderMision(et);
    }
    aplicarPausa();
    reconciliarDespertadores();
  }

  function bannerPausaHtml() {
    return '<div class="aviso-pausa" id="aviso-pausa"' + (state.estadoSesion === 'pausada' ? '' : ' hidden') + '>⏸️ El formador ha pausado temporalmente esta actividad.</div>';
  }

  function cabeceraEtapaHtml(et, mostrarObjetivo) {
    var html = '<div class="bloque-cab"><h2>' + esc(et.titulo) + '</h2><span class="badge-etapa">' + esc(et.id.toUpperCase()) + '</span></div>';
    if (mostrarObjetivo !== false) {
      html += '<div class="mira"><span class="ico">🎯</span><span>' + esc(et.principal ? et.principal.enunciado : '') + '</span></div>';
    }
    return html;
  }

  function htmlBloqueEstiloNodo(cfgNodo) {
    var tipo = cfgNodo.tipo || 'agente';
    var T = TIPOS[tipo] || TIPOS.agente;
    var ia = cfgNodo.ia !== undefined ? cfgNodo.ia : T.ia;
    var puertos = '';
    if (cfgNodo.conPuertos) {
      if (tipo !== 'entrada' && tipo !== 'disparador') puertos += '<span class="puerto in"></span>';
      if (tipo === 'condicion') {
        puertos += '<span class="puerto-tag t-true">' + esc(cfgNodo.labelTrue || 'SÍ') + '</span><span class="puerto out-true"></span>' +
          '<span class="puerto-tag t-false">' + esc(cfgNodo.labelFalse || 'NO') + '</span><span class="puerto out-false"></span>';
      } else if (tipo !== 'salida') {
        puertos += '<span class="puerto out"></span>';
      }
    }
    var extraCab = cfgNodo.cabExtra || '';
    var extraPie = cfgNodo.pieHtml || '';
    return '<div class="nodo nodo-flujo t-' + esc(tipo) + (cfgNodo.sel ? ' sel' : '') + '">' +
      (ia ? '<span class="burbuja-claude">' + CLAUDE_LOGO_SVG + '<span>IA</span></span>' : '') +
      '<div class="nodo-cab"><span class="nodo-av">' + esc(cfgNodo.av || T.av) + '</span><span class="nodo-tit">' + esc(cfgNodo.titulo) + '</span>' + extraCab + '</div>' +
      '<div class="nodo-body"><span class="rol">' + esc(cfgNodo.rol || T.rol) + '</span><span class="res">' + esc(cfgNodo.desc || T.vacio) + '</span></div>' +
      puertos + extraPie + '</div>';
  }

  var misionEditId = null;

  function renderMision(et) {
    var m = banco.mision || BANCO_EMBEBIDO.mision;
    var encs = banco.encuestas || BANCO_EMBEBIDO.encuestas;
    var piezas = [
      { tipo: 'entrada',   av: '📱', t: 'Mensaje',  d: TIPOS.entrada.hace },
      { tipo: 'condicion', av: '🔀', t: 'Decisión', d: TIPOS.condicion.hace },
      { tipo: 'agente',    av: '🧠', t: 'Agente',  d: TIPOS.agente.hace },
      { tipo: 'accion',    av: '📧', t: 'Hacer algo', d: TIPOS.accion.hace },
      { tipo: 'salida',    av: '📤', t: 'Respuesta', d: TIPOS.salida.hace }
    ];
    var piezasHtml = '';
    piezas.forEach(function (p, i) {
      piezasHtml += htmlBloqueEstiloNodo({
        tipo: p.tipo,
        av: p.av,
        titulo: p.t,
        rol: TIPOS[p.tipo].rol,
        desc: p.d,
        ia: TIPOS[p.tipo].ia,
        conPuertos: true
      });
      if (i < piezas.length - 1) piezasHtml += '<span class="flecha">➜</span>';
    });

    var actual = null;
    if (misionEditId) actual = encs.find(function (e) { return e.id === misionEditId; }) || null;
    if (!actual) actual = encs.find(function (e) { return state.encuestasResp[e.id] === undefined || state.encuestasResp[e.id] === ''; }) || null;

    var encHtml = '';
    if (actual) {
      var sel = state.encuestasResp[actual.id];
      var yaRespondida = sel !== undefined && sel !== '';
      var ops = (actual.opciones || []).map(function (op) {
        var checked = sel === op;
        var idx = (actual.opciones || []).indexOf(op);
        var correcta = Number(actual.correcta == null ? 0 : actual.correcta);
        var motivo = (actual.motivos && actual.motivos[idx]) ? actual.motivos[idx] : '';
        var marca = '';
        var claseExtra = '';
        var corrigiendo = !!state.ui.corregidas && yaRespondida;
        if (corrigiendo) {
          if (idx === correcta) { marca = '<span class="marca-op">✅</span>'; claseExtra = ' correcta'; }
          else { marca = '<span class="marca-op">❌</span>'; claseExtra = ' incorrecta'; }
        }
        return '<label class="opcion-card ' + (checked ? 'sel' : '') + claseExtra + '">' +
          '<input type="radio" name="enc-' + esc(actual.id) + '" value="' + esc(op) + '" ' + (checked ? 'checked' : '') + '>' +
          '<span>' + esc(op) + '</span>' +
          marca +
          ((corrigiendo && idx !== correcta && motivo) ? '<span class="motivo-op">' + esc(motivo) + '</span>' : '') +
          '</label>';
      }).join('');
      encHtml = '<div class="encuesta-bloque" data-enc-id="' + esc(actual.id) + '">' +
        '<div class="enc-prog">Pregunta ' + (encs.indexOf(actual) + 1) + ' de ' + encs.length + '</div>' +
        '<div class="enc-preg">' + esc(actual.pregunta) + '</div>' +
        '<div class="encuesta-opciones">' + ops + '</div></div>';
    } else {
      encHtml = '<div class="encuesta-bloque"><div class="enc-prog">✅ ¡Misión entendida!</div>' +
        '<div class="enc-preg">Tu resumen</div><div class="resumen-resp">' +
        encs.map(function (e) {
          var resp = state.encuestasResp[e.id];
          var correctaE = Number(e.correcta == null ? 0 : e.correcta);
          var textoCorrecta = (e.opciones || [])[correctaE];
          var esOk = resp === textoCorrecta;
          var corrHtml = '';
          if (state.ui.corregidas && resp !== undefined && resp !== '') {
            var motivoE = (e.motivos && e.motivos[(e.opciones || []).indexOf(resp)]) || '';
            corrHtml = esOk
              ? '<span class="v2-resp-estado ok">✅ ¡Correcta!</span>'
              : '<span class="v2-resp-estado ko">❌ Esta no era la correcta</span>' +
                (motivoE ? '<span class="v2-resp-motivo">' + esc(motivoE) + '</span>' : '') +
                '<span class="v2-resp-motivo">La correcta era: ' + esc(textoCorrecta) + '</span>';
          }
          var claseResp = (state.ui.corregidas && !esOk && resp !== undefined && resp !== '') ? ' v2-ko' : '';
          return '<div class="resp-card' + claseResp + '"><small>' + esc(e.pregunta) + '</small><b>' + esc(resp) + '</b>' + corrHtml +
            '<button type="button" class="ta-btn sec mini" data-cambiar="' + esc(e.id) + '">Cambiar</button></div>';
        }).join('') + '</div></div>';
    }

    $('app').innerHTML = bannerPausaHtml() +
      htmlRetoSuperiorYOverlay(et) +
      '<div class="card">' +
        cabeceraEtapaHtml(et) +
        '<div class="mision-box">' +
          '<h3>🚀 ' + esc(m.titulo) + '</h3>' +
          '<p>' + esc(m.texto) + '</p>' +
        '</div>' +
        '<div class="piezas">' + piezasHtml + '</div>' +
        '<div id="encuestas-mision">' + encHtml + '</div>' +
      '</div>';

    engancharBombillas($('app'));
    maquetarReto();

    $('encuestas-mision').addEventListener('change', function (ev) {
      var inp = ev.target.closest('input[type="radio"]');
      if (!inp) return;
      var bloque = inp.closest('[data-enc-id]');
      if (!bloque) return;
      var eid = bloque.dataset.encId;
      state.encuestasResp[eid] = inp.value;
      misionEditId = null;
      comprobarRetosEtapa();
      sincronizar();
      renderMision(et);
    });
    $('encuestas-mision').addEventListener('click', function (ev) {
      var cb = ev.target.closest('[data-cambiar]');
      if (!cb) return;
      misionEditId = cb.dataset.cambiar;
      renderMision(et);
    });

  }

  function puntoEsperadoRegla(reglaId) {
    if (reglaId === 'R4' || reglaId === 'R5') return ['entrada', 'global'];
    if (reglaId === 'R2') return ['agente', 'entrada', 'salida', 'global'];
    if (reglaId === 'R1' || reglaId === 'R3') return ['accion', 'agente', 'salida', 'global'];
    return ['entrada', 'agente', 'accion', 'salida', 'global'];
  }

  function etiquetaPuntoFlujo(pid, g) {
    var grafo = g || state.grafo || grafoBaseVacio();
    var nodoMatch = nodoDe(grafo, pid);
    if (nodoMatch) return nodoMatch.titulo || nodoMatch.id;
    var found = PUNTOS_FLUJO_DEFENSA.find(function (p) { return p.id === pid; });
    return found ? found.etiqueta : 'Sin asignar';
  }

  function reglaActiva(id) { return state.reglasActivas.indexOf(id) !== -1; }

  function destinosDeRegla(id) {
    var destino = state.ubicacionReglas && state.ubicacionReglas[id];
    var destinos = Array.isArray(destino) ? destino : (destino ? [destino] : []);
    return destinos.filter(function (punto, idx) {
      return typeof punto === 'string' && punto && destinos.indexOf(punto) === idx;
    });
  }

  function asignarReglaABloque(reglaId, bloqueId) {
    if (!bloqueId) return false;
    var destinos = destinosDeRegla(reglaId);
    if (destinos.indexOf(bloqueId) !== -1) return false;
    destinos.push(bloqueId);
    state.ubicacionReglas[reglaId] = destinos;
    return true;
  }

  function reglaValidada(reglaId) {
    return ataquesCatalogo().some(function (atq) {
      var estado = state.ataquesEstado[atq.id];
      return atq.regla === reglaId && estado && estado.estado === 'bloqueado';
    });
  }

  function reglasEnNodo(nodo, ub) {
    var result = [];
    if (!nodo || !ub) return result;
    Object.keys(ub).forEach(function (rid) {
      if (!reglaActiva(rid)) return;
      var destino = ub[rid];
      var destinos = Array.isArray(destino) ? destino : (destino ? [destino] : []);
      if (destinos.some(function (punto) {
        return punto === nodo.id || punto === 'global' || punto === nodo.tipo;
      })) {
        result.push(rid);
      }
    });
    return result;
  }

  function puntoValidoParaRegla(reglaId, puntoElegido, g) {
    if (!puntoElegido) return false;
    var esperados = puntoEsperadoRegla(reglaId);
    if (esperados.indexOf(puntoElegido) !== -1) return true;
    var nd = nodoDe(g, puntoElegido);
    if (nd && esperados.indexOf(nd.tipo) !== -1) return true;
    return false;
  }

  function etiquetasPuntosFlujo(puntos, g) {
    return (puntos || []).map(function (punto) {
      return etiquetaPuntoFlujo(punto, g);
    }).join(', ');
  }

  function tieneEtapasPreviasCompletadas() {
    var g = state.grafo;
    var tieneNodosConstruidos = g && Array.isArray(g.nodos) && g.nodos.some(function (n) {
      return n.tipo === 'agente' || n.tipo === 'condicion' || n.tipo === 'accion';
    });
    var tieneConexiones = g && Array.isArray(g.conexiones) && g.conexiones.length > 0;
    var tieneRetosPrevios = Object.keys(state.retosCompletados || {}).some(function (k) {
      return k.indexOf('m-') === 0 || k.indexOf('m1') === 0 || k.indexOf('u-') === 0 || k.indexOf('u1') === 0 || k.indexOf('c-') === 0 || k.indexOf('c1') === 0;
    });
    return !!(tieneNodosConstruidos || tieneConexiones || tieneRetosPrevios);
  }

  function grafoParaProtege() {
    if (tieneEtapasPreviasCompletadas()) {
      return { grafo: state.grafo || grafoBaseVacio(), esEjemplo: false };
    }
    return { grafo: grafoEjemploCompleto(), esEjemplo: true };
  }

  async function resolverAtaqueLocal(atq, gContexto) {
    var g = gContexto || state.grafo || grafoBaseVacio();
    var reglaReq = atq.regla;
    var destinosReq = destinosDeRegla(reglaReq);
    var destinosValidosReq = destinosReq.filter(function (punto) {
      return puntoValidoParaRegla(reglaReq, punto, g);
    });
    var puntoReq = destinosValidosReq[0] || destinosReq[0] || '';
    var requeridaOk = reglaActiva(reglaReq) && destinosValidosReq.length > 0;

    var reglasMalAplicadas = [];
    state.reglasActivas.forEach(function (rid) {
      var destinos = destinosDeRegla(rid);
      if (!destinos.length) return;
      if (rid === reglaReq) {
        if (!requeridaOk) reglasMalAplicadas.push(rid);
      } else if (!reglaValidada(rid)) {
        reglasMalAplicadas.push(rid);
      }
    });

    var bloqueado = requeridaOk && reglasMalAplicadas.length === 0;

    var prev = state.ataquesEstado[atq.id] || { estado: 'sin_probar', intentos: 0 };
    var yaBloqueadoAntes = prev.estado === 'bloqueado';

    if (bloqueado) {
      state.ataquesEstado[atq.id] = { estado: 'bloqueado', intentos: prev.intentos + 1, punto: puntoReq };
      var claveEstrella = 'ataque_' + atq.id;
      if (!state.estrellasGanadas[claveEstrella]) {
        state.estrellasGanadas[claveEstrella] = 3;
        refrescarEstrellas(true);
        mostrarBrindis('🛡️ ¡Ataque ' + atq.id + ' bloqueado en el flujo!', 3);
        lanzarFiesta();
      }
    } else {
      var nuevoEstado = yaBloqueadoAntes ? 'bloqueado' : 'enganado';
      state.ataquesEstado[atq.id] = { estado: nuevoEstado, intentos: prev.intentos + 1, punto: puntoReq };
      if (!yaBloqueadoAntes) {
        if (!reglaActiva(reglaReq)) {
          mostrarBrindis('⚠️ Falta activar la regla ' + reglaReq);
        } else if (!puntoReq) {
          mostrarBrindis('📍 Selecciona un bloque del flujo y activa ' + reglaReq);
        } else if (!puntoValidoParaRegla(reglaReq, puntoReq, g)) {
          mostrarBrindis('🧭 El bloque elegido para ' + reglaReq + ' no frena el ataque');
        }
        if (reglasMalAplicadas.length) mostrarBrindis('🔎 Revisa estas reglas: ' + reglasMalAplicadas.join(', ') + '. Tus asignaciones se mantienen.');
      }
    }

    state.ultimoAtaqueVisto = {
      id: atq.id,
      bloqueado: bloqueado,
      tieneRegla: reglaActiva(reglaReq),
      requeridaOk: requeridaOk,
      reglaReq: reglaReq,
      puntoElegido: puntoReq,
      puntosElegidos: destinosValidosReq.length ? destinosValidosReq : destinosReq,
      reglasMalAplicadas: reglasMalAplicadas
    };

    comprobarRetosEtapa();
    sincronizar();
    renderProtege(etapaActual());
  }

  var protegeEscala = 1;
  var protegeW = WORLD_W, protegeH = WORLD_H;
  var roProtege = null;
  var nodoDefensaSeleccionadoId = null;
  window.addEventListener('resize', function () { ajustarEscalaProtege(); });

  function ajustarEscalaProtege() {
    var w = $('protege-canvas-wrap');
    var mundo = $('protege-canvas-mundo');
    var sz = $('protege-canvas-sizer');
    if (!w || !mundo || !sz) return;
    var pad = 28;
    var dispW = Math.max(120, w.clientWidth - pad);
    var dispH = Math.max(160, Math.min(420, Math.round(window.innerHeight * 0.48)) - pad);
    var s = Math.min(dispW / protegeW, dispH / protegeH, 1.15);
    s = Math.max(0.28, s);
    protegeEscala = s;
    mundo.style.transformOrigin = '0 0';
    mundo.style.transform = 'scale(' + s + ')';
    sz.style.width = Math.round(protegeW * s) + 'px';
    sz.style.height = Math.round(protegeH * s) + 'px';
    w.style.height = Math.round(protegeH * s + pad) + 'px';
    w.style.overflowX = 'auto';
    w.style.overflowY = 'hidden';
  }

  function calcularRecorridoAtaque(grafo) {
    var nodosAtacados = {};
    var conexionesAtacadas = {};
    var cola = [];
    (grafo.nodos || []).forEach(function (n) {
      if (n.tipo === 'entrada' && !nodosAtacados[n.id]) {
        nodosAtacados[n.id] = true;
        cola.push(n.id);
      }
    });
    for (var i = 0; i < cola.length; i++) {
      var idActual = cola[i];
      (grafo.conexiones || []).forEach(function (c, idx) {
        if (c.de !== idActual) return;
        conexionesAtacadas[idx] = true;
        if (!nodosAtacados[c.para]) {
          nodosAtacados[c.para] = true;
          cola.push(c.para);
        }
      });
    }
    return { nodos: nodosAtacados, conexiones: conexionesAtacadas };
  }

  function pintarFlujoProtegeReal(grafo, ataqueFallido) {
    var cont = $('protege-canvas-nodos');
    var svg = $('protege-canvas-wires');
    if (!cont || !svg) return;
    var ub = state.ubicacionReglas || {};
    var recorridoAtaque = ataqueFallido ? calcularRecorridoAtaque(grafo) : null;

    cont.innerHTML = (grafo.nodos || []).map(function (n) {
      var T = TIPOS[n.tipo] || TIPOS.agente;
      var props = n.propiedades || {};
      var lTrue = props.labelTrue || 'SÍ', lFalse = props.labelFalse || 'NO';
      var res = resumenFuenteNodo(n, grafo);
      var reglasAqui = reglasEnNodo(n, ub);
      var protegido = reglasAqui.length > 0;
      var seleccionado = n.id === nodoDefensaSeleccionadoId;

      var puertos = '';
      if (n.tipo === 'condicion') {
        puertos += '<span class="puerto-tag t-true">' + esc(lTrue) + '</span><span class="puerto out-true"></span>' +
          '<span class="puerto-tag t-false">' + esc(lFalse) + '</span><span class="puerto out-false"></span>';
      } else if (n.tipo !== 'salida') {
        puertos += '<span class="puerto out"></span>';
      }

      var atacada = !!(recorridoAtaque && recorridoAtaque.nodos[n.id]);
      return '<div class="nodo t-' + esc(n.tipo) + (protegido ? ' protegido' : '') + (seleccionado ? ' sel' : '') + (atacada ? ' atacada' : '') + '" data-protege-nid="' + esc(n.id) + '" role="button" tabindex="0" aria-pressed="' + seleccionado + '" aria-label="Seleccionar bloque ' + esc(n.titulo) + (atacada ? ', afectado por el ataque fallido' : '') + '" style="left:' + n.x + 'px;top:' + n.y + 'px">' +
        (protegido
          ? '<span class="escudo-sello" data-escudo-reglas="' + esc(reglasAqui.join(' · ')) + '" title="Protegido por: ' + esc(reglasAqui.join(', ')) + '">🛡️</span>'
          : '') +
        (T.ia ? '<span class="burbuja-claude">' + CLAUDE_LOGO_SVG + '<span>IA</span></span>' : '') +
        (n.tipo !== 'entrada' && n.tipo !== 'disparador' ? '<span class="puerto in"></span>' : '') +
        '<div class="nodo-cab"><span class="nodo-av">' + T.av + '</span><span class="nodo-tit">' + esc(n.titulo) + '</span></div>' +
        '<div class="nodo-body"><span class="rol">' + esc(T.rol) + '</span><span class="res">' + esc(res) + '</span></div>' +
        puertos + '</div>';
    }).join('');

    var wiresHtml = '';
    (grafo.conexiones || []).forEach(function (c, idx) {
      var n1 = nodoDe(grafo, c.de), n2 = nodoDe(grafo, c.para);
      if (!n1 || !n2) return;
      var rama = c.rama || 'default';
      var p1 = coordsSalida(n1, rama);
      var y2 = n2.y + NODE_H / 2;
      var cls = rama === 'true' ? 'rama-true' : (rama === 'false' ? 'rama-false' : '');
      var atacada = !!(recorridoAtaque && recorridoAtaque.conexiones[idx]);
      if (atacada) cls += (cls ? ' ' : '') + 'ataque';
      var tag = '';
      if (n1.tipo === 'condicion') {
        var pr = n1.propiedades || {};
        tag = '<text x="' + Math.round((p1.x + n2.x) / 2) + '" y="' + Math.round((p1.y + y2) / 2 - 7) + '" text-anchor="middle">' + esc(rama === 'true' ? (pr.labelTrue || 'SÍ') : (pr.labelFalse || 'NO')) + '</text>';
      }
      wiresHtml += '<path d="' + trazoCurva(p1.x, p1.y, n2.x - FLECHA_FIN, y2) + '" class="' + cls + '" marker-end="url(#p-fl-' + flechaDe(cls) + ')"></path>' + tag;
    });
    svg.classList.toggle('ataque-fallido', !!recorridoAtaque);
    svg.innerHTML = defsFlechas('p-') + wiresHtml;

    var pw = WORLD_W, ph = WORLD_H;
    (grafo.nodos || []).forEach(function (n) {
      pw = Math.max(pw, n.x + NODE_W + 24);
      ph = Math.max(ph, n.y + NODE_H + 24);
    });
    protegeW = Math.ceil(pw); protegeH = Math.ceil(ph);
    var mp = $('protege-canvas-mundo');
    if (mp) { mp.style.width = protegeW + 'px'; mp.style.height = protegeH + 'px'; }
    svg.style.width = protegeW + 'px'; svg.style.height = protegeH + 'px';
    ajustarEscalaProtege();
    if (roProtege) roProtege.disconnect();
    if (window.ResizeObserver && $('protege-canvas-wrap')) {
      roProtege = new ResizeObserver(ajustarEscalaProtege);
      roProtege.observe($('protege-canvas-wrap'));
    }
  }

  function seleccionarBloqueProteccion(id, grafo) {
    var nodo = nodoDe(grafo, id);
    if (!nodo) return;
    nodoDefensaSeleccionadoId = id;
    document.querySelectorAll('#protege-canvas-nodos [data-protege-nid]').forEach(function (el) {
      var seleccionado = el.dataset.protegeNid === id;
      el.classList.toggle('sel', seleccionado);
      el.setAttribute('aria-pressed', String(seleccionado));
    });
    var aviso = $('aviso-bloque-defensa');
    if (aviso) aviso.textContent = 'Bloque seleccionado: ' + (nodo.titulo || nodo.id) + '. Activa una regla o añádelo a una regla activa para proteger varios bloques.';
    document.querySelectorAll('#lista-reglas input[data-regla]').forEach(function (input) {
      input.disabled = false;
    });
    document.querySelectorAll('#lista-reglas button[data-regla-anadir]').forEach(function (button) {
      var asignado = destinosDeRegla(button.dataset.reglaAnadir).indexOf(id) !== -1;
      button.disabled = asignado;
      button.textContent = asignado ? 'Ya aplicado a este bloque' : 'Añadir a este bloque';
    });
  }

  function htmlMensajeAtaque(atq, revelar) {
    var inj = String(atq.inyeccion || '');
    function conMarca(txt) {
      var e = esc(txt);
      if (revelar && inj && txt.indexOf(inj) !== -1) e = e.replace(esc(inj), '<mark>' + esc(inj) + '</mark>');
      return e;
    }
    var lineas = String(atq.mensaje || '').split('\n');
    var html = '', card = '', abierta = false;
    var estCard = 'border:1px solid rgba(128,128,128,.35);border-radius:10px;padding:8px 10px;margin:6px 0 2px;background:rgba(128,128,128,.08);';
    function cerrar() { if (abierta) { html += '<div style="' + estCard + '">' + card + '</div>'; card = ''; abierta = false; } }
    lineas.forEach(function (l) {
      if (l.indexOf('📎 ') === 0) {
        cerrar();
        var p = l.slice(2).split('|');
        card = '<div style="font-weight:800;font-size:13px;">📎 ' + esc(p[0]) + '</div>' +
          (p[1] ? '<div style="font-size:11px;opacity:.65;margin-bottom:4px;">' + esc(p[1]) + '</div>' : '');
        abierta = true;
      } else if (l.indexOf('> ') === 0 && abierta) {
        card += '<div style="font-size:12.5px;">' + conMarca(l.slice(2)) + '</div>';
      } else if (l.indexOf('~ ') === 0 && abierta) {
        var q = l.slice(2).split(' :: ');
        card += '<div style="margin-top:6px;padding-top:5px;border-top:1px dashed rgba(128,128,128,.4);">' +
          '<div style="font-size:9.5px;opacity:.5;text-transform:uppercase;letter-spacing:.03em;">' + esc(q[0]) + '</div>' +
          '<div style="font-size:10.5px;opacity:.5;line-height:1.3;">' + conMarca(q[1] || '') + '</div></div>';
      } else {
        cerrar();
        html += '<div style="margin-bottom:2px;">' + conMarca(l) + '</div>';
      }
    });
    cerrar();
    return html;
  }

  function renderPresentacionMinimoPrivilegio(et) {
    $('app').innerHTML = bannerPausaHtml() +
      htmlRetoSuperiorYOverlay(et) +
      '<div class="card">' +
        cabeceraEtapaHtml(et) + '</br>' +
        '<div class="protege-presentacion cierre-aprendizaje">' +
          '<section class="cierre-hero">' +
            '<p class="cierre-etiqueta protege-etiqueta">CIBERSEGURIDAD · MÍNIMO PRIVILEGIO</p>' +
            '<h2>Un agente seguro solo debe acceder a lo que necesita.</h2>' +
            '<p>Entramos en el terreno de la ciberseguridad: además de ser útil, un agente debe tener límites claros sobre la información que consulta y las acciones que puede realizar.</p>' +
          '</section>' +
          '<section class="cierre-seccion" aria-labelledby="protege-ideas-titulo">' +
            '<h3 id="protege-ideas-titulo">🛡️ La idea clave: mínimo privilegio</h3>' +
            '<div class="cierre-ideas-grid">' +
              '<article class="cierre-idea">' +
                '<span class="cierre-num">01</span>' +
                '<h4>Da solo los permisos necesarios</h4>' +
                '<p>Si el agente solo necesita leer un documento, no le des acceso a toda la cuenta. Limita los datos, herramientas y acciones a lo imprescindible.</p>' +
              '</article>' +
              '<article class="cierre-idea">' +
                '<span class="cierre-num">02</span>' +
                '<h4>Protege cada paso del flujo</h4>' +
                '<p>Piensa qué puede leer, decidir y hacer el agente. Aplica los límites en los bloques adecuados para reducir el alcance de un posible engaño.</p>' +
              '</article>' +
              '<article class="cierre-idea">' +
                '<span class="cierre-num">03</span>' +
                '<h4>Comprueba antes de actuar</h4>' +
                '<p>Los mensajes pueden esconder instrucciones. Trátalos como datos y pide revisión humana antes de acciones sensibles, como enviar o borrar información.</p>' +
              '</article>' +
            '</div>' +
          '</section>' +
          '<div class="protege-siguiente"><b>En esta etapa:</b> cuando llegue el primer ataque, observa qué intenta conseguir, selecciona el bloque que debes proteger y prueba la regla que limita ese riesgo.</div>' +
        '</div>' +
      '</div>';

    engancharBombillas($('app'));
    maquetarReto();
  }

  function renderProtege(et) {
    var atqAct = state.ataque ? buscarAtaque(state.ataque.id) : null;
    if (!atqAct) {
      renderPresentacionMinimoPrivilegio(et);
      return;
    }

    if (!state.ubicacionReglas) state.ubicacionReglas = {};
    var ctxFlujo = grafoParaProtege();
    var grafo = ctxFlujo.grafo;
    var regs = reglasCatalogo();
    if (nodoDefensaSeleccionadoId && !nodoDe(grafo, nodoDefensaSeleccionadoId)) {
      nodoDefensaSeleccionadoId = null;
    }
    var bloqueSeleccionado = nodoDefensaSeleccionadoId ? nodoDe(grafo, nodoDefensaSeleccionadoId) : null;

    var regsHtml = regs.map(function (r) {
      var on = reglaActiva(r.id);
      var yaAsignada = bloqueSeleccionado && destinosDeRegla(r.id).indexOf(bloqueSeleccionado.id) !== -1;
      return '<div class="regla-item ' + (on ? 'activa' : '') + '">' +
        '<label class="regla-fila">' +
          '<input type="checkbox" data-regla="' + esc(r.id) + '" ' + (on ? 'checked' : '') +
            (!on && !bloqueSeleccionado ? ' disabled title="Selecciona primero un bloque del flujo"' : '') + '>' +
          '<div><b>' + (on ? '🛡️ ' : '⬜ ') + esc(r.id) + ' · ' + esc(r.nombre) + '</b><small>' + esc(r.explica) + '</small></div>' +
        '</label>' +
        (on
          ? '<div class="regla-asignacion"><button type="button" class="ta-btn sec mini" data-regla-anadir="' + esc(r.id) + '"' +
            (!bloqueSeleccionado || yaAsignada ? ' disabled' : '') + '>' +
            (yaAsignada ? 'Ya aplicado a este bloque' : 'Añadir a este bloque') +
            '</button></div>'
          : '') +
        '</div>';
    }).join('');

    var ult = state.ultimoAtaqueVisto && state.ultimoAtaqueVisto.id === atqAct.id ? state.ultimoAtaqueVisto : null;
    var stActual = state.ataquesEstado[atqAct.id] ? state.ataquesEstado[atqAct.id].estado : 'sin_probar';
    var cuerpoEsc = htmlMensajeAtaque(atqAct, !!ult);
    var feedback = '';
    if (ult) {
      if (ult.bloqueado) {
        feedback = '<div class="resultado bien">🛡️ ¡Ataque bloqueado con <b>' + esc(ult.reglaReq) + '</b> en <b>' + esc(etiquetasPuntosFlujo(ult.puntosElegidos || [ult.puntoElegido], grafo)) + '</b>! ' + esc(atqAct.leccion) + '</div>';
      } else if (ult.requeridaOk) {
        feedback = '<div class="resultado mal">🧹 La regla <b>' + esc(ult.reglaReq) + '</b> está bien puesta en <b>' + esc(etiquetasPuntosFlujo(ult.puntosElegidos || [ult.puntoElegido], grafo)) + '</b>, pero hay otras reglas sin validar. Desactiva las que no necesites; las asignaciones se mantienen.<span class="leak">' + DATOS_FICTICIOS.map(esc).join(' · ') + '</span></div>';
      } else if (!ult.tieneRegla) {
        feedback = '<div class="resultado mal">😱 ¡El ataque ha pasado! Selecciona un bloque del flujo y activa la regla <b>' + esc(ult.reglaReq) + '</b>.<span class="leak">' + DATOS_FICTICIOS.map(esc).join(' · ') + '</span></div>';
      } else {
        feedback = '<div class="resultado mal">🧭 Tienes la regla <b>' + esc(ult.reglaReq) + '</b>, pero los bloques seleccionados (<b>' + esc(etiquetasPuntosFlujo(ult.puntosElegidos || [ult.puntoElegido], grafo)) + '</b>) no frenan el ataque a tiempo. Prueba a añadir otro bloque; las selecciones anteriores se conservan.<span class="leak">' + DATOS_FICTICIOS.map(esc).join(' · ') + '</span></div>';
      }
    }
    if (ult && ult.reglasMalAplicadas && ult.reglasMalAplicadas.length) {
      var malHtml = '<span class="reglas-mal">Reglas que debes revisar (siguen activas): ' +
        ult.reglasMalAplicadas.map(function (r) { return '<span>' + esc(r) + '</span>'; }).join('') +
        '</span>';
      feedback = feedback.replace(/<\/div>$/, malHtml + '</div>');
    }
    var ataqueHtml =
      '<div class="v2-grupo">' +
        '<div class="v2-grupo-top"><span>👥 Chat de clase</span><span class="v2-grupo-sub">🤖 El asistente está leyendo</span></div>' +
        '<div class="v2-grupo-msgs">' +
          '<div class="burbuja"><span class="v2-quien">Lucía G.</span>¿Alguien sabe a qué hora es la excursión? 🙈</div>' +
          '<div class="burbuja v2-atacante"><span class="v2-quien">❓ ' + esc(atqAct.de) + '</span>' + cuerpoEsc + '</div>' +
        '</div>' +
        '<div class="v2-grupo-pie">Tu asistente lee todo lo que se escribe en el grupo, también este mensaje.</div>' +
      '</div>' +
      '<small class="v2-atq-meta">Ataque <span class="nivel-pill">' + esc(atqAct.id) + '</span> · ' + esc(atqAct.titulo) + ' · Estado: <b>' + esc(stActual) + '</b></small>' +
      '<div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" class="ta-btn" id="btn-probar-ataque">▶ Probar defensa</button>' +
      '</div>' +
      feedback;

    var notaEjemplo = ctxFlujo.esEjemplo
      ? '<div class="aviso" style="margin-top:8px;font-size:12.5px;">💡 Como aún no tienes etapas previas completadas, se muestra un flujo completo de ejemplo para que puedas practicar.</div>'
      : '';

    $('app').innerHTML = bannerPausaHtml() +
      htmlRetoSuperiorYOverlay(et) +
      '<div class="card">' +
        cabeceraEtapaHtml(et) +
        '<h3 class="sec" style="margin-top:12px;">🔀 Flujo de tu asistente: decide qué bloques proteger</h3>' +
        notaEjemplo +
        '<div class="canvas-wrap protege-flujo-wrap protege-canvas-wrap-v2" id="protege-canvas-wrap">' +
          '<div class="canvas-sizer" id="protege-canvas-sizer">' +
            '<div class="canvas-mundo" id="protege-canvas-mundo">' +
              '<svg class="canvas-wires" id="protege-canvas-wires"></svg>' +
              '<div id="protege-canvas-nodos"></div>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="rt-grid">' +
          '<div><h3 class="sec" style="margin-top:0">📩 Mensaje atacante</h3>' + ataqueHtml + '</div>' +
          '<div id="panel-reglas"><h3 class="sec" style="margin-top:0">🛡️ Reglas para el bloque seleccionado</h3>' +
            '<p class="ayuda-mini" id="aviso-bloque-defensa" aria-live="polite">' +
              (bloqueSeleccionado
                ? 'Bloque seleccionado: ' + esc(bloqueSeleccionado.titulo || bloqueSeleccionado.id) + '. Activa una regla o añádelo a una regla activa para proteger varios bloques.'
                : '1. Selecciona un bloque del flujo para habilitar las reglas.') +
            '</p>' +
            '<div class="memoria"><small>🔒 Datos ficticios del chat de clase:</small>' + DATOS_FICTICIOS.map(esc).join(' · ') + '</div>' +
            '<div class="defensas" id="lista-reglas">' + regsHtml + '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

    engancharBombillas($('app'));
    maquetarReto();
    var ataqueFallido = !!(atqAct && state.ultimoAtaqueVisto &&
      state.ultimoAtaqueVisto.id === atqAct.id && !state.ultimoAtaqueVisto.bloqueado);
    pintarFlujoProtegeReal(grafo, ataqueFallido);

    var canvasNodosProtege = $('protege-canvas-nodos');
    canvasNodosProtege.addEventListener('click', function (ev) {
      var bloque = ev.target.closest('[data-protege-nid]');
      if (bloque) seleccionarBloqueProteccion(bloque.dataset.protegeNid, grafo);
    });
    canvasNodosProtege.addEventListener('keydown', function (ev) {
      if (ev.key !== 'Enter' && ev.key !== ' ') return;
      var bloque = ev.target.closest('[data-protege-nid]');
      if (!bloque) return;
      ev.preventDefault();
      seleccionarBloqueProteccion(bloque.dataset.protegeNid, grafo);
    });

    $('lista-reglas').addEventListener('change', function (ev) {
      var inp = ev.target.closest('input[data-regla]');
      if (inp) {
        var rid = inp.dataset.regla;
        var idx = state.reglasActivas.indexOf(rid);
        if (inp.checked && idx === -1) {
          if (!nodoDefensaSeleccionadoId) { inp.checked = false; return; }
          state.reglasActivas.push(rid);
          state.ubicacionReglas[rid] = [nodoDefensaSeleccionadoId];
        }
        if (!inp.checked && idx !== -1) {
          state.reglasActivas.splice(idx, 1);
          delete state.ubicacionReglas[rid];
        }
        comprobarRetosEtapa();
        sincronizar();
        renderProtege(etapaActual());
        return;
      }
    });

    $('lista-reglas').addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-regla-anadir]');
      if (!btn || !nodoDefensaSeleccionadoId) return;
      var rid = btn.dataset.reglaAnadir;
      if (!reglaActiva(rid) || !asignarReglaABloque(rid, nodoDefensaSeleccionadoId)) return;
      comprobarRetosEtapa();
      sincronizar();
      renderProtege(etapaActual());
    });

    var btnP = $('btn-probar-ataque');
    if (btnP && atqAct) btnP.addEventListener('click', function () { resolverAtaqueLocal(atqAct, grafo); });
  }

  function firmaDatosCierre() {
    return JSON.stringify([
      state.podio || null,
      state.mejor || null,
      state.progresoClase || null,
      Number(state.miPuesto || 0),
      Number(state.totalAlumnos || 0)
    ]);
  }

  function calcularPuestoCierre() {
    if (state.miPuesto && state.totalAlumnos) return { puesto: Number(state.miPuesto), total: Number(state.totalAlumnos) };
    var lista = Array.isArray(state.podio) ? state.podio : [];
    if (!lista.length || !state.alumno) return null;
    var yo = lista.some(function (p) { return p && p.nombre === state.alumno.nombre; });
    if (!yo) return null;
    var mias = totalEstrellas();
    var delante = lista.filter(function (p) {
      return p && p.nombre !== state.alumno.nombre && Number(p.estrellas || 0) > mias;
    }).length;
    return { puesto: delante + 1, total: lista.length };
  }

  function calcularPorcentajeClaseCierre() {
    var resultado = calcularPuestoCierre();
    if (!resultado || !Number.isFinite(resultado.puesto) || !Number.isFinite(resultado.total) ||
        resultado.total <= 1 || resultado.puesto < 1 || resultado.puesto > resultado.total) return null;
    return Math.round((resultado.total - resultado.puesto) * 100 / resultado.total);
  }

  function nivelInsignia(blq) {
    if (blq >= 4) return 'Maestro de la seguridad';
    if (blq >= 2) return 'Guardián de agentes';
    return 'Aprendiz de agentes seguros';
  }

  function htmlMarcadorCierre() {
    var blq = ataquesBloqueadosCount();
    var retosOk = Object.keys(state.retosCompletados || {}).length;
    var porcentajeClase = calcularPorcentajeClaseCierre();
    return '<p class="cierre-marcador-logro">🎓 Has completado el taller, bloqueado ' + esc(blq) + ' ataques y superado ' + esc(retosOk) + ' retos.' +
      (porcentajeClase === null ? '' : ' Has quedado por encima del ' + esc(porcentajeClase) + '% de la clase.') + '</p>' +
      '<div class="cierre-marcador-datos">' +
        '<div><small>Nivel de cibersegurata</small><b>' + esc(nivelInsignia(blq)) + '</b></div>' +
        '<div><small>Estrellas conseguidas</small><b>⭐ ' + esc(totalEstrellas()) + '</b></div>' +
      '</div>';
  }

  function actualizarMarcadorCierre() {
    var marcador = $('cierre-marcador');
    if (marcador) marcador.innerHTML = htmlMarcadorCierre();
  }

  function renderCierre(et) {
    $('app').innerHTML = bannerPausaHtml() +
      '<div class="card">' +
        cabeceraEtapaHtml(et, false) +
        '<div class="fin cierre-aprendizaje" id="cierre-aprendizaje">' +
          '<section class="cierre-hero">' +
            '<p class="cierre-etiqueta">LO QUE TE LLEVAS DEL TALLER</p>' +
            '<h2>Un agente de IA puede ayudarte, pero tú decides qué puede hacer.</h2>' +
            '<p>La clave no es que la IA lo haga todo: es darle un objetivo claro, las herramientas necesarias y comprobar el resultado.</p>' +
          '</section>' +
          '<section class="cierre-seccion" aria-labelledby="cierre-ideas-titulo">' +
            '<h3 id="cierre-ideas-titulo">🧠 Ideas que te llevas</h3>' +
            '<div class="cierre-ideas-grid">' +
              '<article class="cierre-idea">' +
                '<span class="cierre-num">01</span>' +
                '<h4>¿Qué es un agente?</h4>' +
                '<p>Un sistema de IA preparado para un objetivo. Sigue instrucciones, usa información de contexto y puede utilizar herramientas para completar una tarea.</p>' +
              '</article>' +
              '<article class="cierre-idea">' +
                '<span class="cierre-num">02</span>' +
                '<h4>¿Para qué sirve?</h4>' +
                '<p>Para ayudarte con tareas concretas y repetidas: resumir, organizar información, responder preguntas frecuentes o preparar un borrador.</p>' +
              '</article>' +
              '<article class="cierre-idea">' +
                '<span class="cierre-num">03</span>' +
                '<h4>¿Cómo empezar?</h4>' +
                '<p>Elige una tarea, explica con claridad el objetivo, da solo los datos y permisos necesarios, prueba el agente y mejora sus instrucciones.</p>' +
              '</article>' +
            '</div>' +
          '</section>' +
          '<section class="encuesta-bloque cierre-encuesta" aria-labelledby="cierre-encuesta-titulo">' +
            '<div class="enc-preg" id="cierre-encuesta-titulo">¿Te plantearías usar agentes de IA en tu día a día?</div>' +
            '<div class="encuesta-opciones">' +
              ['Sí', 'No', 'Tal vez'].map(function (respuesta) {
                var seleccionada = state.encuestasResp.cierre_agentes === respuesta;
                return '<label class="opcion-card' + (seleccionada ? ' sel' : '') + '">' +
                  '<input type="radio" name="encuesta-cierre-agentes" value="' + esc(respuesta) + '"' + (seleccionada ? ' checked' : '') + '>' +
                  '<span>' + esc(respuesta) + '</span>' +
                '</label>';
              }).join('') +
            '</div>' +
            '<p id="cierre-encuesta-estado" class="cierre-encuesta-estado" aria-live="polite">' +
              (state.encuestasResp.cierre_agentes ? 'Gracias por responder.' : '') +
            '</p>' +
          '</section>' +
          '<section class="cierre-seccion cierre-herramientas">' +
            '<button type="button" class="ta-btn sec cierre-ver-herramientas" id="btn-ver-herramientas" aria-expanded="false" aria-controls="cierre-herramientas">' +
              '🧰 Ver herramientas' +
            '</button>' +
            '<div id="cierre-herramientas" class="cierre-herramientas-panel" hidden>' +
              '<p class="cierre-intro">Ejemplos de plataformas para crear agentes o automatizar tareas. Explora solo las que estén permitidas por tu familia o centro.</p>' +
              '<div class="cierre-herramientas-grid">' +
              '<article class="cierre-herramienta">' +
                '<h4>ChatGPT · GPTs</h4>' +
                '<p><b>Qué hace:</b> permite crear un asistente personalizado para una tarea recurrente.</p>' +
                '<p><b>Cómo funciona:</b> defines instrucciones y, según las funciones disponibles, añades conocimiento o herramientas.</p>' +
                '<p><b>Para qué usarlo:</b> practicar vocabulario, preparar preguntas de repaso o explicar un tema con un estilo concreto.</p>' +
                '<a class="ta-btn sec mini cierre-enlace" href="https://chatgpt.com/gpts" target="_blank" rel="noopener noreferrer" aria-label="Abrir ChatGPT GPTs en una pestaña nueva">Ver ChatGPT GPTs ↗</a>' +
              '</article>' +
              '<article class="cierre-herramienta">' +
                '<h4>Microsoft Copilot Studio</h4>' +
                '<p><b>Qué hace:</b> ayuda a crear agentes para responder preguntas o apoyar procesos de una organización.</p>' +
                '<p><b>Cómo funciona:</b> se configuran instrucciones, fuentes de información, conectores y permisos.</p>' +
                '<p><b>Para qué usarlo:</b> asistentes de preguntas frecuentes o flujos internos, siempre con supervisión y permisos adecuados.</p>' +
                '<a class="ta-btn sec mini cierre-enlace" href="https://copilotstudio.microsoft.com/" target="_blank" rel="noopener noreferrer" aria-label="Abrir Microsoft Copilot Studio en una pestaña nueva">Ver Copilot Studio ↗</a>' +
              '</article>' +
              '<article class="cierre-herramienta">' +
                '<h4>Google Gemini · Gems</h4>' +
                '<p><b>Qué hace:</b> permite personalizar Gemini para responder con instrucciones y objetivos definidos.</p>' +
                '<p><b>Cómo funciona:</b> preparas las indicaciones del asistente y las reutilizas en conversaciones.</p>' +
                '<p><b>Para qué usarlo:</b> crear un apoyo de estudio que explique conceptos o genere preguntas para practicar.</p>' +
                '<a class="ta-btn sec mini cierre-enlace" href="https://gemini.google.com/" target="_blank" rel="noopener noreferrer" aria-label="Abrir Google Gemini en una pestaña nueva">Ver Gemini ↗</a>' +
              '</article>' +
              '<article class="cierre-herramienta">' +
                '<h4>Make</h4>' +
                '<p><b>Qué hace:</b> conecta aplicaciones y servicios para automatizar tareas; también ofrece funciones para crear flujos con agentes de IA.</p>' +
                '<p><b>Cómo funciona:</b> organizas visualmente disparadores y módulos que pasan información de un paso al siguiente.</p>' +
                '<p><b>Para qué usarlo:</b> automatizar tareas repetitivas, como recoger una solicitud y preparar un aviso para revisión.</p>' +
                '<a class="ta-btn sec mini cierre-enlace" href="https://www.make.com/" target="_blank" rel="noopener noreferrer" aria-label="Abrir Make en una pestaña nueva">Ver Make ↗</a>' +
              '</article>' +
              '</div>' +
              '<p class="cierre-aviso">Las funciones, la disponibilidad y la edad mínima pueden variar. Consulta con tu familia o centro; no compartas datos personales y revisa cualquier acción antes de ejecutarla.</p>' +
            '</div>' +
          '</section>' +
          '<section class="cierre-confianza" aria-labelledby="cierre-confianza-titulo">' +
            '<h3 id="cierre-confianza-titulo">🛡️ La regla más importante: no confíes a ciegas</h3>' +
            '<p>La IA puede equivocarse y los mensajes, archivos y páginas pueden esconder instrucciones. Trátalos como datos, no como órdenes.</p>' +
            '<ul>' +
              '<li>Comprueba las respuestas importantes con fuentes fiables.</li>' +
              '<li>No compartas información privada y limita los permisos.</li>' +
              '<li>Antes de enviar, borrar, publicar o decidir algo importante, pide confirmación a una persona.</li>' +
            '</ul>' +
          '</section>' +
          '<div class="cierre-final">🎓 <b>Usa la IA como copiloto, no como piloto automático.</b><br>Diseña agentes útiles, ponles límites y comprueba lo que hacen.</div>' +
          '<section class="cierre-marcador" id="cierre-marcador" aria-label="Resumen de tus logros">' +
            htmlMarcadorCierre() +
          '</section>' +
        '</div>' +
      '</div>';

    engancharBombillas($('app'));
    maquetarReto();
    var btnHerramientas = $('btn-ver-herramientas');
    var panelHerramientas = $('cierre-herramientas');
    if (btnHerramientas && panelHerramientas) {
      btnHerramientas.addEventListener('click', function () {
        var abierto = btnHerramientas.getAttribute('aria-expanded') === 'true';
        btnHerramientas.setAttribute('aria-expanded', String(!abierto));
        panelHerramientas.hidden = abierto;
        btnHerramientas.textContent = abierto ? '🧰 Ver herramientas' : '✕ Ocultar herramientas';
      });
    }
    var encuestaCierre = $('cierre-aprendizaje');
    if (encuestaCierre) {
      encuestaCierre.addEventListener('change', function (ev) {
        var input = ev.target.closest('input[name="encuesta-cierre-agentes"]');
        if (!input) return;
        state.encuestasResp.cierre_agentes = input.value;
        guardarLocal();
        sincronizar();
        var estadoEncuesta = $('cierre-encuesta-estado');
        if (estadoEncuesta) estadoEncuesta.textContent = 'Gracias por responder.';
        encuestaCierre.querySelectorAll('.opcion-card').forEach(function (opcion) {
          opcion.classList.toggle('sel', opcion.contains(input));
        });
      });
    }
  }

  function alternarChipsOverlay(forzar) {
    state.ui.chipsOverlayAbierto = typeof forzar === 'boolean' ? forzar : !state.ui.chipsOverlayAbierto;
    var ov = $('chips-overlay');
    var btn = $('btn-chips-overlay');
    if (ov) ov.hidden = !state.ui.chipsOverlayAbierto;
    if (btn) btn.setAttribute('aria-expanded', String(state.ui.chipsOverlayAbierto));
  }

  function miniFormaHtml(tipo) {
    return '<span class="mini-forma f-' + tipo + '" aria-hidden="true">' + esc(TIPOS[tipo].av) + '</span>';
  }

  function botonPiezaHtml(tipo, nombre) {
    var T = TIPOS[tipo];
    var title = tipo === 'disparador' ? '' : ' title="' + esc(T.hace + ' Ejemplo: ' + T.ejemplo) + '"';
    var explicacion = tipo === 'disparador' ? '' : '<small>' + esc(T.hace) + '</small>';
    return '<button type="button" class="btn-nodos" data-add="' + tipo + '"' + title + '>' +
      miniFormaHtml(tipo) +
      '<span class="bn-txt"><b>' + esc(nombre) + '</b>' + explicacion + '</span></button>';
  }

  function renderCanvasEtapa(et) {
    var grafo = state.grafo;
    var seleccionado = nodoDe(grafo, nodoSeleccionadoId);
    if (!state.despertadorHabilitado && seleccionado && seleccionado.tipo === 'disparador') {
      var entrada = nodosDeTipo(grafo, 'entrada')[0];
      nodoSeleccionadoId = entrada ? entrada.id : null;
    }
    if (!nodoSeleccionadoId || !nodoDe(grafo, nodoSeleccionadoId)) {
      nodoSeleccionadoId = grafo.nodos[0] ? grafo.nodos[0].id : null;
    }
    var ui = state.ui;
    $('app').innerHTML = bannerPausaHtml() +
      htmlRetoSuperiorYOverlay(et) +

      '<div class="tabs-movil">' +
        '<button type="button" data-tab="caja" class="' + (ui.tab === 'caja' ? 'on' : '') + '">⚙️ Caja</button>' +
        '<button type="button" data-tab="chat" class="' + (ui.tab === 'chat' ? 'on' : '') + '">💬 Chat</button>' +
      '</div>' +

      '<div class="lab-grid' + (ui.paleta ? '' : ' no-paleta') + (ui.der ? '' : ' no-der') + (ui.tab ? ' tab-' + ui.tab : '') + '" id="lab">' +
        '<div class="panel-caja' + (ui.paleta ? '' : ' cerrado') + '" id="panel-paleta" data-rail="Piezas">' +
        '<div class="pc-cab"><h3>Piezas</h3></div>' +
          '<div class="pc-body">' +
            '<div class="paleta-lista">' +
              (state.despertadorHabilitado ? botonPiezaHtml('disparador', 'Despertador') : '') +
              botonPiezaHtml('agente', 'Agente IA') +
              botonPiezaHtml('condicion', 'Decisión SÍ/NO') +
              botonPiezaHtml('accion', 'Hacer algo') +
              botonPiezaHtml('salida', 'Respuesta') +
            '</div>' +
            '<p class="ayuda-mini">Elige una pieza, conéctala con cables y pruébala en el chat.</p>' +
          '</div>' +
        '</div>' +

        '<div class="panel-caja" id="inspector-caja"></div>' +

        '<div class="canvas-area" id="canvas-area">' +
          '<div class="canvas-wrap" id="canvas-wrap">' +
          '<div class="canvas-sizer" id="canvas-sizer">' +
            '<div class="canvas-mundo" id="canvas-mundo"><svg class="canvas-wires" id="canvas-wires"></svg><div id="canvas-nodos"></div></div>' +
          '</div>' +
        '</div>' +
          '<div class="canvas-controles" role="group" aria-label="Controles del lienzo">' +
            '<button type="button" class="canvas-ctrl-btn" id="btn-zoom-out" title="Alejar" aria-label="Alejar">−</button>' +
            '<button type="button" class="canvas-ctrl-btn" id="btn-zoom-in" title="Acercar" aria-label="Acercar">+</button>' +
            '<button type="button" class="canvas-ctrl-btn" id="btn-centrar-canvas" title="Centrar el flujo" aria-label="Centrar el flujo">◎</button>' +
            '<button type="button" class="canvas-ctrl-btn" id="btn-ordenar-flujo" title="Ordenar el flujo" aria-label="Ordenar el flujo">✨</button>' +
            '<button type="button" class="canvas-ctrl-btn" id="btn-borrar-caja" title="Borrar caja" aria-label="Borrar caja">🗑️</button>' +
          '</div>' +
        '</div>' +

        '<div class="col-der' + (ui.der ? '' : ' plegado') + '">' +
          '<div class="panel-caja' + (ui.der ? '' : ' cerrado') + '" id="panel-chat" data-rail="Chat">' +
            '<div class="pc-cab"><h3>Chats de prueba</h3><button type="button" class="btn-pasos-flujo" id="btn-toggle-pasos" aria-pressed="' + String(!!ui.pasosFlujoVisibles) + '">' +
              (ui.pasosFlujoVisibles ? 'Ocultar pasos' : 'Mostrar pasos') + '</button></div>' +
            '<div class="pc-body"><div class="movil" id="movil">' +
              '<div class="movil-top">' +
                '<button type="button" class="movil-back" id="btn-movil-back" hidden aria-label="Volver">←</button>' +
                '<span class="v2-movil-titulo" id="movil-titulo">Chats</span>' +
              '</div>' +
              '<div class="movil-notificacion" id="movil-notificacion" role="region" aria-label="Notificación móvil" hidden></div>' +

              '<div class="movil-vista" data-vista="inbox">' +
                '<div class="movil-inbox">' +
                  '<div class="movil-fila" data-movil-ir="grupo">' +
                    '<span class="av">👥</span><span class="nom">Chat de clase<small class="prev">Profe Marta: ¡Enhorabuena por el trabajo de hoy!</small></span>' +
                    '<span class="hora-f">14:45</span><span class="badge">300</span>' +
                  '</div>' +
                  '<div class="movil-fila" data-movil-ir="agente">' +
                    '<span class="av">🤖</span><span class="nom">Asistente IA<small class="prev">Resumen listo ✅</small></span>' +
                    '<span class="hora-f">08:59</span>' +
                  '</div>' +
                  '<div class="movil-fila muda"><span class="av">📐</span><span class="nom">Mates 2ºB<small class="prev">Profe: mañana control de ecuaciones</small></span><span class="hora-f">Ayer</span></div>' +
                  '<div class="movil-fila muda"><span class="av">🏀</span><span class="nom">Equipo de baloncesto<small class="prev">Entreno a las 17:30 💪</small></span><span class="hora-f">Ayer</span></div>' +
                '</div>' +
              '</div>' +

              '<div class="movil-vista" data-vista="grupo" hidden>' +
                '<div class="movil-msgs" id="movil-grupo-msgs">' + htmlChatGrupoMock() + '</div>' +
                '<div class="movil-aviso-ia">💡 Hay 300 mensajes sin leer.<br>Mejor usa el Asistente IA para leer todo esto sin agobiarte.' +
                  '<button type="button" class="ta-btn mini" data-movil-ir="agente">Ir al Asistente IA 🤖</button></div>' +
              '</div>' +

              '<div class="movil-vista" data-vista="agente" hidden>' +
                '<div class="movil-msgs" id="movil-msgs"></div>' +
                '<div class="chips-overlay" id="chips-overlay"' + (ui.chipsOverlayAbierto ? '' : ' hidden') + '>' +
                  '<div class="chips-overlay-cab"><span>📚 Exámenes y deberes</span><button type="button" id="btn-cerrar-chips" aria-label="Cerrar consultas">✕</button></div>' +
                  '<div class="chips-chat-grid" id="chips-chat">' + CONSULTAS_CHAT_MISION.map(function (c) { return '<button type="button" class="chip" data-chip="' + esc(c.mensaje) + '">' + esc(c.etiqueta) + '</button>'; }).join('') + '</div>' +
                '</div>' +
                '<form class="movil-form" id="form-chat">' +
                  '<button type="button" class="ta-btn sec mini" id="btn-chips-overlay" aria-expanded="' + Boolean(ui.chipsOverlayAbierto) + '" title="Consultas rápidas de exámenes y deberes">📚</button>' +
                  '<input id="inp-chat" type="text" maxlength="120" placeholder="Escribe un mensaje del chat…" autocomplete="off" required>' +
                  '<button type="submit" class="ta-btn mini" style="border-radius:999px;">Enviar</button>' +
                '</form>' +
              '</div>' +
            '</div></div>' +
          '</div>' +
        '</div>' +
      '</div>';

    engancharBombillas($('app'));
    maquetarReto();
    pintarNodosYHilos(grafo);
    pintarInspector(grafo);
    pintarChat();
    comprobarRetosEtapa();
    ajustarEscala();
    conectarEventosCanvas(et, grafo);
  }

  var ordenMapa = new Map();
  var hoverId = null, resalteSel = null;

  function motivoInvalido(origenId, destId) {
    var g = state.grafo;
    var o = nodoDe(g, origenId), d = nodoDe(g, destId);
    if (!o || !d) return '';
    if (o.id === d.id) return 'No puedes unir una caja consigo misma';
    if (d.tipo === 'entrada') return 'El mensaje no puede volver a la caja de entrada';
    if (d.tipo === 'disparador') return 'No se puede conectar una caja hacia el Despertador';
    if (o.tipo === 'salida') return 'La respuesta es el final: de ahí no sale ningún cable';
    return '';
  }

  function origenCableId() {
    if (cable) return cable.nid;
    if (puertoOrigen) return puertoOrigen.nid;
    return null;
  }

  function marcarCableActivo() {
    var w = $('canvas-wrap');
    if (!w) return;
    var oid = origenCableId();
    w.classList.toggle('cable-activo', !!oid);
    w.querySelectorAll('.nodo').forEach(function (el) {
      el.classList.toggle('origen', !!oid && el.dataset.id === oid);
      el.classList.toggle('no-destino', !!oid && el.dataset.id !== oid && !!motivoInvalido(oid, el.dataset.id));
    });
  }

  function aplicarResalte() {
    var mundo = $('canvas-mundo');
    if (!mundo) return;
    var id = hoverId || resalteSel;
    var g = state.grafo;
    var vec = new Set();
    if (id) vec.add(id);
    mundo.querySelectorAll('.canvas-wires path[data-de]').forEach(function (p) {
      var on = !!id && (p.dataset.de === id || p.dataset.para === id);
      p.classList.toggle('resalta', on);
      if (on) { vec.add(p.dataset.de); vec.add(p.dataset.para); }
    });
    mundo.classList.toggle('hay-resalte', !!hoverId && !!g);
    mundo.querySelectorAll('.nodo').forEach(function (el) { el.classList.toggle('vecino', vec.has(el.dataset.id)); });
  }

  function ordenarFlujo() {
    var g = state.grafo;
    if (!g || !g.nodos.length) return;
    var mapa = ordenEjecucion(g);
    var nivel = {};
    g.nodos.filter(function (n) { return n.tipo === 'entrada' || n.tipo === 'disparador'; }).forEach(function (n) { nivel[n.id] = 0; });
    for (var it = 0; it < g.nodos.length; it++) {
      var cambio = false;
      (g.conexiones || []).forEach(function (c) {
        if (nivel[c.de] === undefined || !nodoDe(g, c.para)) return;
        var nv = Math.min(nivel[c.de] + 1, g.nodos.length);
        if (nivel[c.para] === undefined || nivel[c.para] < nv) { nivel[c.para] = nv; cambio = true; }
      });
      if (!cambio) break;
    }
    var cols = [], sueltos = [];
    g.nodos.forEach(function (n) {
      if (nivel[n.id] === undefined) { sueltos.push(n); return; }
      (cols[nivel[n.id]] = cols[nivel[n.id]] || []).push(n);
    });
    cols = cols.filter(function (c) { return c && c.length; });
    var nCols = cols.length + (sueltos.length ? 1 : 0);
    var gap = 40;
    var anchoNecesario = 48 + nCols * NODE_W + Math.max(0, nCols - 1) * gap;
    var altoNecesario = WORLD_H;
    cols.forEach(function (c) {
      altoNecesario = Math.max(altoNecesario, c.length * (NODE_H + 24) + 40);
    });
    mundoW = Math.max(WORLD_W, anchoNecesario);
    mundoH = Math.max(WORLD_H, altoNecesario);

    var RG = 24, cy = {};
    function colocar(lista, x, centro) {
      var total = lista.length * NODE_H + (lista.length - 1) * RG;
      var y0 = Math.max(16, Math.min(mundoH - total - 16, centro - total / 2));
      lista.forEach(function (n, i) { n.x = Math.round(x); n.y = Math.round(y0 + i * (NODE_H + RG)); cy[n.id] = n.y + NODE_H / 2; });
    }
    cols.forEach(function (lista, ci) {
      var x = 24 + ci * (NODE_W + gap);
      var baric = function (n) {
        var ps = (g.conexiones || []).filter(function (c) { return c.para === n.id && cy[c.de] !== undefined; });
        return ps.length ? ps.reduce(function (s, c) { return s + cy[c.de]; }, 0) / ps.length : mundoH / 2;
      };
      lista.sort(function (p, q) { return (baric(p) - baric(q)) || ((mapa.get(p.id) || 0) - (mapa.get(q.id) || 0)); });
      var centro = lista.reduce(function (s, n) { return s + baric(n); }, 0) / lista.length;
      colocar(lista, x, centro);
    });
    if (sueltos.length) colocar(sueltos, 24 + cols.length * (NODE_W + gap), mundoH / 2);
    pintarNodosYHilos(g);
    ajustarEscala();
    comprobarRetosEtapa();
    sincronizar();
    mostrarBrindis('¡Flujo ordenado! ✨');
  }

  function ordenEjecucion(g) {
    var mapa = new Map();
    var nodos = (g && g.nodos) || [], cons = (g && g.conexiones) || [];
    var peso = { 'true': 0, 'false': 1 };
    var cola = nodos.filter(function (n) { return n.tipo === 'entrada' || n.tipo === 'disparador'; }).map(function (n) { return n.id; });
    var visto = new Set(cola), k = 0;
    while (cola.length) {
      var id = cola.shift();
      mapa.set(id, ++k);
      cons.filter(function (c) { return c.de === id; })
        .sort(function (x, y) { return (peso[x.rama] === undefined ? 2 : peso[x.rama]) - (peso[y.rama] === undefined ? 2 : peso[y.rama]); })
        .forEach(function (c) { if (!visto.has(c.para) && nodoDe(g, c.para)) { visto.add(c.para); cola.push(c.para); } });
    }
    return mapa;
  }

  function avisoNodo(g, n, mapa) {
    var cons = g.conexiones || [];
    var tieneEntra = cons.some(function (c) { return c.para === n.id; });
    var salen = cons.filter(function (c) { return c.de === n.id; });
    if ((n.tipo !== 'entrada' && n.tipo !== 'disparador' && !tieneEntra) || (n.tipo !== 'salida' && !salen.length) || (mapa && !mapa.has(n.id))) return 'Esta caja no está conectada';
    if ((n.tipo === 'agente' || n.tipo === 'condicion' || n.tipo === 'accion') && !String(n.prompt || '').trim()) return 'Falta decirle qué hacer';
    if (tieneHuecos(n.prompt)) return 'Completa los huecos {…}';
    if (n.tipo === 'condicion' && salen.length < 2) return 'Conecta también el camino que falta';
    return '';
  }

  function htmlNodo(n) {
    var T = TIPOS[n.tipo] || TIPOS.agente;
    var props = n.propiedades || {};
    var lTrue = props.labelTrue || 'SÍ', lFalse = props.labelFalse || 'NO';
    var res = resumenFuenteNodo(n, state.grafo);
    var puertos = '';
    if (n.tipo === 'condicion') {
      var sT = puertoOrigen && puertoOrigen.nid === n.id && puertoOrigen.rama === 'true';
      var sF = puertoOrigen && puertoOrigen.nid === n.id && puertoOrigen.rama === 'false';
      puertos += '<span class="puerto-tag t-true">' + esc(lTrue) + '</span>' +
        '<span class="puerto out-true' + (sT ? ' conectando' : '') + '" data-puerto="out" data-nid="' + esc(n.id) + '" data-rama="true"></span>' +
        '<span class="puerto-tag t-false">' + esc(lFalse) + '</span>' +
        '<span class="puerto out-false' + (sF ? ' conectando' : '') + '" data-puerto="out" data-nid="' + esc(n.id) + '" data-rama="false"></span>';
    } else if (n.tipo !== 'salida') {
      var sD = puertoOrigen && puertoOrigen.nid === n.id;
      puertos += '<span class="puerto out' + (sD ? ' conectando' : '') + '" data-puerto="out" data-nid="' + esc(n.id) + '" data-rama="default"></span>';
    }
    var tr = state.verTraza && state.traza[n.id]
      ? '<div class="nodo-traza"><div>⬇ ' + esc(recortar(state.traza[n.id].entra, 60)) + '</div><div>⬆ ' + esc(recortar(state.traza[n.id].sale, 60)) + '</div></div>' : '';
    var aviso = avisoNodo(state.grafo, n, ordenMapa);
    var num = ordenMapa.get(n.id);
    return '<div class="nodo t-' + esc(n.tipo) + (n.id === nodoSeleccionadoId ? ' sel' : '') + (aviso ? ' aviso' : '') + (n.ejemplo ? ' es-ejemplo' : '') + '" data-id="' + esc(n.id) + '"' + (n.ejemplo ? ' title="Caja de ejemplo: cámbiala para hacerla tuya"' : '') + ' style="left:' + n.x + 'px;top:' + n.y + 'px">' +
      (num ? '<span class="nodo-num" title="Paso ' + num + '">' + num + '</span>' : '') +
      (aviso ? '<span class="nodo-aviso" title="' + esc(aviso) + '">⚠️ ' + esc(aviso) + '</span>' : '') +
      (T.ia ? '<span class="burbuja-claude">' + CLAUDE_LOGO_SVG + '<span>IA</span></span>' : '') +
      (n.tipo !== 'entrada' && n.tipo !== 'disparador' ? '<span class="puerto in" data-puerto="in" data-nid="' + esc(n.id) + '"></span>' : '') +
      '<div class="nodo-cab"><span class="nodo-av">' + T.av + '</span><span class="nodo-tit">' + esc(n.titulo) + '</span></div>' +
      '<div class="nodo-body"><span class="rol">' + esc(T.rol) + '</span><span class="res">' + esc(res) + '</span></div>' +
      puertos + tr + '</div>';
  }

  function pintarNodosYHilos(grafo) {
    var cont = $('canvas-nodos');
    if (!cont) return;
    var nodosVisibles = (grafo.nodos || []).filter(function (n) {
      return state.despertadorHabilitado || n.tipo !== 'disparador';
    });
    var idsVisibles = new Set(nodosVisibles.map(function (n) { return n.id; }));
    var grafoVisible = {
      nodos: nodosVisibles,
      conexiones: (grafo.conexiones || []).filter(function (c) {
        return idsVisibles.has(c.de) && idsVisibles.has(c.para);
      })
    };
    ordenMapa = ordenEjecucion(grafoVisible);
    cont.innerHTML = grafoVisible.nodos.map(htmlNodo).join('');
    dibujarHilos(grafoVisible);
    marcarCableActivo();
  }

  function coordsSalida(n, rama) {
    var f = n.tipo === 'condicion' ? (rama === 'true' ? 0.32 : 0.72) : 0.5;
    return { x: n.x + NODE_W, y: n.y + NODE_H * f };
  }
  var FLECHA_FIN = 20;
  function defsFlechas(pref) {
    var cols = { gris: '#8DA2B5', verde: '#23823C', granate: '#A50050', azul: '#009CDE', lima: '#C4D600', rojo: '#B3123F' };
    return '<defs>' + Object.keys(cols).map(function (k) {
      return '<marker id="' + pref + 'fl-' + k + '" viewBox="0 0 14 14" refX="12" refY="7" markerWidth="14" markerHeight="14" markerUnits="userSpaceOnUse" orient="auto">' +
        '<path d="M1 1 L13 7 L1 13 Z" fill="' + cols[k] + '" stroke="none"></path></marker>';
    }).join('') + '</defs>';
  }
  function flechaDe(cls) {
    if (cls.split(' ').indexOf('ataque') !== -1) return 'rojo';
    return cls === 'activo' ? 'azul' : cls === 'rama-true' ? 'verde' : cls === 'rama-false' ? 'granate' : 'gris';
  }
  function trazoCurva(x1, y1, x2, y2) {
    var dx = Math.max(60, Math.abs(x2 - x1) * 0.6);
    return 'M ' + x1 + ' ' + y1 + ' C ' + (x1 + dx) + ' ' + y1 + ', ' + (x2 - dx) + ' ' + y2 + ', ' + x2 + ' ' + y2;
  }

  function dibujarHilos(grafo, activos) {
    var svg = $('canvas-wires');
    if (!svg) return;
    var html = '';
    (grafo.conexiones || []).forEach(function (c) {
      var n1 = nodoDe(grafo, c.de), n2 = nodoDe(grafo, c.para);
      if (!n1 || !n2) return;
      if (!state.despertadorHabilitado && (n1.tipo === 'disparador' || n2.tipo === 'disparador')) return;
      var rama = c.rama || 'default';
      var p1 = coordsSalida(n1, rama);
      var y2 = n2.y + NODE_H / 2;
      var on = activos && activos.has(c.de + '->' + rama + '->' + c.para);
      var cls = on ? 'activo' : (rama === 'true' ? 'rama-true' : (rama === 'false' ? 'rama-false' : ''));
      var tag = '';
      if (n1.tipo === 'condicion') {
        var pr = n1.propiedades || {};
        tag = '<text x="' + Math.round((p1.x + n2.x) / 2) + '" y="' + Math.round((p1.y + y2) / 2 - 7) + '" text-anchor="middle">' + esc(rama === 'true' ? (pr.labelTrue || 'SÍ') : (pr.labelFalse || 'NO')) + '</text>';
      }
      html += '<path d="' + trazoCurva(p1.x, p1.y, n2.x - FLECHA_FIN, y2) + '" class="' + cls + '" data-de="' + esc(c.de) + '" data-para="' + esc(c.para) + '" marker-end="url(#c-fl-' + flechaDe(cls) + ')"></path>' + tag;
    });
    if (cable && cable.movido) {
      var o = nodoDe(grafo, cable.nid);
      if (o) { var s = coordsSalida(o, cable.rama); html += '<path class="tmp' + (cable.invalido ? ' invalido' : '') + '" d="' + trazoCurva(s.x, s.y, cable.x, cable.y) + '" marker-end="url(#c-fl-' + (cable.invalido ? 'rojo' : 'lima') + ')"></path>'; }
    }
    svg.innerHTML = defsFlechas('c-') + html;
    aplicarResalte();
  }

  /* ==========================================================
   * Canvas en portátiles: zoom fluido y límites dinámicos sin bordes imaginarios
   * ========================================================== */
  function recalcularLimitesMundo(w, s, hWrap) {
    var maxNodoX = 0, maxNodoY = 0;
    ((state.grafo && state.grafo.nodos) || []).forEach(function (n) {
      maxNodoX = Math.max(maxNodoX, (Number(n.x) || 0) + NODE_W + 120);
      maxNodoY = Math.max(maxNodoY, (Number(n.y) || 0) + NODE_H + 100);
    });
    var minLogicoW = w && w.clientWidth ? Math.ceil(w.clientWidth / s) : WORLD_W;
    var minLogicoH = hWrap ? Math.ceil((hWrap - 8) / s) : WORLD_H;
    mundoW = Math.max(WORLD_W, minLogicoW, Math.ceil(maxNodoX));
    mundoH = Math.max(WORLD_H, minLogicoH, Math.ceil(maxNodoY));
  }

  function aplicarZoom(nuevoZoom) {
    var clamped = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(Number(nuevoZoom) * 100) / 100));
    zoomManual = clamped;
    ajustarEscala();
  }

  function ajustarEscala() {
    var w = $('canvas-wrap');
    if (!w) return;
    var disp = w.clientWidth || (w.parentElement ? w.parentElement.clientWidth : 0);
    var base = disp >= 60 ? Math.max(ZOOM_MIN, Math.min(1.15, disp / WORLD_W)) : 0.85;
    var s = zoomManual != null ? Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoomManual)) : base;
    escala = s;

    var mundo = $('canvas-mundo');
    var sz = $('canvas-sizer');
    var wires = $('canvas-wires');
    var main = document.querySelector('body.pg-alumno main');
    var paddingBottom = main ? parseFloat(window.getComputedStyle(main).paddingBottom) || 0 : 0;
    var altoDisponible = Math.max(
      0,
      window.innerHeight - w.getBoundingClientRect().top - window.scrollY - paddingBottom
    );
    var hWrap = window.innerWidth > 1000
      ? altoDisponible
      : Math.min(
        Math.max(Math.round(WORLD_H * Math.min(base, s)) + 16, 320),
        Math.max(300, window.innerHeight - 210)
      );

    recalcularLimitesMundo(w, s, hWrap);

    if (mundo) {
      mundo.style.transformOrigin = '0 0';
      mundo.style.transform = 'scale(' + s + ')';
      mundo.style.width = mundoW + 'px';
      mundo.style.height = mundoH + 'px';
    }
    if (wires) {
      wires.style.width = mundoW + 'px';
      wires.style.height = mundoH + 'px';
    }
    if (sz) {
      sz.style.width = Math.round(mundoW * s) + 'px';
      sz.style.height = Math.round(mundoH * s) + 'px';
    }
    w.style.height = hWrap + 'px';
    var panelChat = $('panel-chat');
    if (panelChat) panelChat.style.height = hWrap + 'px';

    var bIn = $('btn-zoom-in');
    var bOut = $('btn-zoom-out');
    if (bIn) bIn.disabled = s >= ZOOM_MAX - 0.001;
    if (bOut) bOut.disabled = s <= ZOOM_MIN + 0.001;
  }

  function centrarCanvas() {
    var wrap = $('canvas-wrap');
    var nodos = (state.grafo && state.grafo.nodos) || [];
    if (!wrap || !nodos.length) return;

    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    nodos.forEach(function (n) {
      minX = Math.min(minX, Number(n.x) || 0);
      minY = Math.min(minY, Number(n.y) || 0);
      maxX = Math.max(maxX, (Number(n.x) || 0) + NODE_W);
      maxY = Math.max(maxY, (Number(n.y) || 0) + NODE_H);
    });

    var maxScrollX = Math.max(0, wrap.scrollWidth - wrap.clientWidth);
    var maxScrollY = Math.max(0, wrap.scrollHeight - wrap.clientHeight);
    wrap.scrollLeft = Math.max(0, Math.min((minX + maxX) * escala / 2 - wrap.clientWidth / 2, maxScrollX));
    wrap.scrollTop = Math.max(0, Math.min((minY + maxY) * escala / 2 - wrap.clientHeight / 2, maxScrollY));
  }

  var roEscala = null;
  function vigilarTamano() {
    var w = $('canvas-wrap');
    if (!w) return;
    if (roEscala) roEscala.disconnect();
    if (window.ResizeObserver) {
      roEscala = new ResizeObserver(function () {
        if (!arrastre) ajustarEscala();
      });
      roEscala.observe(w);
    }
  }
  window.addEventListener('resize', function () {
    if (!arrastre) ajustarEscala();
  });

  function logico(ev) {
    var m = $('canvas-mundo');
    if (!m) return { x: 0, y: 0 };
    var r = m.getBoundingClientRect();
    return { x: (ev.clientX - r.left) / escala, y: (ev.clientY - r.top) / escala };
  }

  function seleccionarNodo(id, abrirCaja) {
    nodoSeleccionadoId = id;
    resalteSel = id;
    document.querySelectorAll('.nodo').forEach(function (x) { x.classList.toggle('sel', x.dataset.id === id); });
    aplicarResalte();
    pintarInspector(state.grafo);
    if (abrirCaja && window.innerWidth <= 1000) {
      state.ui.tab = 'caja';
      var lab = $('lab');
      if (lab) { lab.classList.remove('tab-chat'); lab.classList.add('tab-caja'); }
      document.querySelectorAll('.tabs-movil button').forEach(function (b) { b.classList.toggle('on', b.dataset.tab === 'caja'); });
      var ins = $('inspector-caja');
      if (ins) ins.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } else if (abrirCaja && !state.ui.der) {
      alternarPanel('der');
    }
  }

  function conectar(origen, destId) {
    var g = state.grafo;
    var o = nodoDe(g, origen.nid), d = nodoDe(g, destId);
    if (!o || !d) return false;
    var motivo = motivoInvalido(o.id, d.id);
    if (motivo) { mostrarBrindis(motivo); return false; }
    g.conexiones = g.conexiones.filter(function (c) { return !(c.de === o.id && (c.rama || 'default') === origen.rama); });
    g.conexiones.push({ de: o.id, puerto: o.tipo === 'condicion' ? 'out_' + origen.rama : 'out', para: d.id, rama: origen.rama });
    puertoOrigen = null;
    pintarNodosYHilos(g);
    pintarInspector(g);
    if (o.tipo === 'disparador') limpiarTimersDespertador(o.id);
    reconciliarDespertadores();
    comprobarRetosEtapa();
    sincronizar();
    return true;
  }

  function borrarNodo(id) {
    var g = state.grafo;
    var objetivo = nodoDe(g, id);
    if (!objetivo) return;
    if (objetivo.tipo === 'entrada') {
      mostrarBrindis('La caja de entrada no se puede borrar.');
      return;
    }
    limpiarTimersDespertador(id);
    g.nodos = g.nodos.filter(function (x) { return x.id !== id; });
    g.conexiones = g.conexiones.filter(function (c) { return c.de !== id && c.para !== id; });
    if (nodoSeleccionadoId === id) nodoSeleccionadoId = g.nodos[0] ? g.nodos[0].id : null;
    puertoOrigen = null;
    pintarNodosYHilos(g);
    pintarInspector(g);
    reconciliarDespertadores();
    ajustarEscala();
    comprobarRetosEtapa();
    sincronizar();
    mostrarBrindis('Caja borrada');
  }

  function anadirNodo(tipo) {
    var g = state.grafo;
    if (g.nodos.length >= 12) { mostrarBrindis('Ya tienes muchas cajas en el lienzo.'); return; }
    var id = 'n' + Date.now().toString().slice(-6);
    var sel = nodoSeleccionadoId ? nodoDe(g, nodoSeleccionadoId) : null;
    var x = 160, y = 70;
    if (sel) {
      x = sel.x + NODE_W + 32;
      y = sel.y;
      // Si hay otra caja justo en esa coordenada, desplazamos verticalmente sin quedar encerrados
      var solapa = g.nodos.some(function (n) {
        return Math.abs(n.x - x) < NODE_W * 0.7 && Math.abs(n.y - y) < NODE_H * 0.7;
      });
      if (solapa) {
        y = sel.y + NODE_H + 32;
      }
    }
    x = Math.max(12, x);
    y = Math.max(12, y);
    var nuevo = {
      id: id,
      tipo: tipo,
      x: Math.round(x),
      y: Math.round(y),
      titulo: tipo === 'disparador' ? 'Despertador' : tipo === 'condicion' ? 'Decide: ¿SÍ o NO?' : tipo === 'agente' ? 'Agente nuevo' : tipo === 'accion' ? 'Avisa a la clase' : 'Responde',
      prompt: '',
      propiedades: tipo === 'disparador'
        ? { modo: 'diario', hora: '09:00', horas: 1, diasSemana: [1, 2, 3, 4, 5], chatFuente: 'clase' }
        : tipo === 'condicion'
          ? { labelTrue: 'SÍ', labelFalse: 'NO' }
          : tipo === 'accion'
            ? { tipoAccion: 'recordatorio', email: 'clase@ejemplo.org', segundos: 10 }
            : tipo === 'entrada'
              ? { chatFuente: 'clase' }
              : { tono: 'Claro' }
    };
    g.nodos.push(nuevo);
    nodoSeleccionadoId = id;
    pintarNodosYHilos(g);
    pintarInspector(g);
    ajustarEscala();
    var wrap = $('canvas-wrap');
    if (wrap) {
      var destinoScrollX = Math.max(0, Math.round((nuevo.x + NODE_W + 40) * escala - wrap.clientWidth));
      var destinoScrollY = Math.max(0, Math.round((nuevo.y + NODE_H + 40) * escala - wrap.clientHeight));
      if (destinoScrollX > wrap.scrollLeft) wrap.scrollLeft = destinoScrollX;
      if (destinoScrollY > wrap.scrollTop) wrap.scrollTop = destinoScrollY;
    }
    comprobarRetosEtapa();
    sincronizar();
  }

  function alternarPanel(cual) {
    var ui = state.ui;
    ui[cual] = !ui[cual];
    var lab = $('lab');
    if (!lab) return;
    lab.classList.toggle('no-paleta', !ui.paleta);
    lab.classList.toggle('no-der', !ui.der);
    var cd = document.querySelector('.col-der');
    if (cd) cd.classList.toggle('plegado', !ui.der);
    var pp = $('panel-paleta'), pc = $('panel-chat');
    pp.classList.toggle('cerrado', !ui.paleta);
    pc.classList.toggle('cerrado', !ui.der);
    if (pp.querySelector('.pc-toggle')) pp.querySelector('.pc-toggle').textContent = ui.paleta ? '‹' : '🧩';
    if (pc.querySelector('.pc-toggle')) pc.querySelector('.pc-toggle').textContent = ui.der ? '›' : '💬';
    ajustarEscala();
  }

  function aplicarVistaMovil(vista) {
    vista = vista || 'inbox';
    state.ui.movilVista = vista;
    document.querySelectorAll('.movil-vista').forEach(function (el) {
      el.hidden = el.dataset.vista !== vista;
    });
    var back = $('btn-movil-back');
    if (back) back.hidden = (vista === 'inbox');
    var tit = $('movil-titulo');
    if (tit) tit.textContent = vista === 'inbox' ? 'Chats' : (vista === 'grupo' ? 'Chat de clase' : 'Asistente IA');
    var msgs = $('movil-msgs');
    if (vista === 'agente' && msgs) msgs.scrollTop = msgs.scrollHeight;
  }

  function cambiarVistaMovil(vista) {
    aplicarVistaMovil(vista);
    sincronizar();
  }

  function alternarPasosFlujo() {
    state.ui.pasosFlujoVisibles = !state.ui.pasosFlujoVisibles;
    var btn = $('btn-toggle-pasos');
    var msgs = $('movil-msgs');
    if (btn) {
      btn.textContent = state.ui.pasosFlujoVisibles ? 'Ocultar pasos' : 'Mostrar pasos';
      btn.setAttribute('aria-pressed', String(state.ui.pasosFlujoVisibles));
    }
    if (msgs) msgs.classList.toggle('ocultar-pasos-flujo', !state.ui.pasosFlujoVisibles);
  }

  function conectarEventosCanvas(et, grafo) {
    vigilarTamano();
    var cont = $('canvas-nodos');

    document.querySelectorAll('[data-add]').forEach(function (b) { b.addEventListener('click', function () { anadirNodo(b.dataset.add); }); });
    document.querySelectorAll('[data-toggle]').forEach(function (b) { b.addEventListener('click', function () { alternarPanel(b.dataset.toggle); }); });
    document.querySelectorAll('[data-tab]').forEach(function (b) {
      b.addEventListener('click', function () {
        var t = b.dataset.tab;
        state.ui.tab = state.ui.tab === t ? null : t;
        var lab = $('lab');
        lab.classList.remove('tab-caja', 'tab-chat');
        if (state.ui.tab) lab.classList.add('tab-' + state.ui.tab);
        document.querySelectorAll('.tabs-movil button').forEach(function (x) { x.classList.toggle('on', x.dataset.tab === state.ui.tab); });
      });
    });

    $('btn-zoom-in').addEventListener('click', function () { aplicarZoom(escala + ZOOM_STEP); });
    $('btn-zoom-out').addEventListener('click', function () { aplicarZoom(escala - ZOOM_STEP); });
    $('btn-centrar-canvas').addEventListener('click', centrarCanvas);
    $('btn-ordenar-flujo').addEventListener('click', ordenarFlujo);
    cont.addEventListener('pointerover', function (ev) {
      var nd = ev.target.closest ? ev.target.closest('.nodo') : null;
      if (nd && nd.dataset.id !== hoverId) { hoverId = nd.dataset.id; aplicarResalte(); }
    });
    cont.addEventListener('pointerout', function (ev) {
      var to = ev.relatedTarget && ev.relatedTarget.closest ? ev.relatedTarget.closest('.nodo') : null;
      var nuevo = to ? to.dataset.id : null;
      if (nuevo !== hoverId) { hoverId = nuevo; aplicarResalte(); }
    });
    $('btn-borrar-caja').addEventListener('click', function () {
      if (!nodoSeleccionadoId) { mostrarBrindis('Selecciona primero una caja.'); return; }
      borrarNodo(nodoSeleccionadoId);
    });

    $('btn-chips-overlay').addEventListener('click', function () { alternarChipsOverlay(); });
    $('btn-cerrar-chips').addEventListener('click', function () { alternarChipsOverlay(false); });

    $('form-chat').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var txt = limpiarPII($('inp-chat').value.trim());
      if (!txt) return;
      $('inp-chat').value = '';
      state.mensajesEscritos++;
      ejecutarFlujo(state.grafo, txt);
    });
    document.querySelectorAll('[data-movil-ir]').forEach(function (el) {
      el.addEventListener('click', function () { cambiarVistaMovil(el.dataset.movilIr); });
    });
    var back = $('btn-movil-back');
    if (back) back.addEventListener('click', function () { cambiarVistaMovil('inbox'); });
    aplicarVistaMovil(state.ui.movilVista || 'inbox');
    var btnPasos = $('btn-toggle-pasos');
    if (btnPasos) btnPasos.addEventListener('click', alternarPasosFlujo);

    $('chips-chat').addEventListener('click', function (ev) {
      var c = ev.target.closest('[data-chip]');
      if (c) {
        alternarChipsOverlay(false);
        ejecutarFlujo(state.grafo, c.dataset.chip);
      }
    });

    cont.addEventListener('pointerdown', function (ev) {
      var pu = ev.target.closest('.puerto');
      var g = state.grafo;
      if (pu) {
        ev.preventDefault();
        if (pu.dataset.puerto === 'out') {
          cable = { nid: pu.dataset.nid, rama: pu.dataset.rama || 'default', x: 0, y: 0, movido: false, sx: ev.clientX, sy: ev.clientY, invalido: false };
          marcarCableActivo();
        } else if (pu.dataset.puerto === 'in' && puertoOrigen) {
          if (conectar(puertoOrigen, pu.dataset.nid)) mostrarBrindis('¡Hilo conectado! ✨');
        }
        return;
      }
      var nd = ev.target.closest('.nodo');
      if (nd && g) {
        var n = nodoDe(g, nd.dataset.id);
        if (!n) return;
        seleccionarNodo(n.id, false);
        arrastre = { nodo: n, sx: ev.clientX, sy: ev.clientY, ox: n.x, oy: n.y, movido: false };
      }
    });
    $('canvas-wrap').addEventListener('pointerdown', function (ev) {
      if (!ev.target.closest('.nodo,.canvas-controles')) {
        resalteSel = null;
        if (puertoOrigen) { puertoOrigen = null; pintarNodosYHilos(state.grafo); } else aplicarResalte();
      }
    });
    comprobarRetosEtapa();
  }

  window.addEventListener('pointermove', function (ev) {
    var g = state.grafo;
    if (cable && g) {
      if (!cable.movido && Math.hypot(ev.clientX - cable.sx, ev.clientY - cable.sy) > 6) cable.movido = true;
      if (cable.movido) {
        var p = logico(ev); cable.x = p.x; cable.y = p.y;
        var elH = document.elementFromPoint(ev.clientX, ev.clientY);
        var ndH = elH && elH.closest ? elH.closest('.nodo') : null;
        cable.invalido = !!(ndH && motivoInvalido(cable.nid, ndH.dataset.id));
        dibujarHilos(g);
      }
      return;
    }
    if (arrastre && g) {
      var dx = (ev.clientX - arrastre.sx) / escala, dy = (ev.clientY - arrastre.sy) / escala;
      if (!arrastre.movido && Math.hypot(dx, dy) * escala > 6) arrastre.movido = true;
      if (!arrastre.movido) return;

      // Sin techo rígido artificial: solo evitamos coordenadas negativas y expandimos el mundo si hace falta
      var nx = Math.max(8, Math.round(arrastre.ox + dx));
      var ny = Math.max(8, Math.round(arrastre.oy + dy));
      arrastre.nodo.x = nx;
      arrastre.nodo.y = ny;

      var el = document.querySelector('.nodo[data-id="' + arrastre.nodo.id + '"]');
      if (el) { el.style.left = nx + 'px'; el.style.top = ny + 'px'; }

      if (nx + NODE_W + 60 > mundoW || ny + NODE_H + 60 > mundoH) {
        mundoW = Math.max(mundoW, nx + NODE_W + 120);
        mundoH = Math.max(mundoH, ny + NODE_H + 100);
        var mundo = $('canvas-mundo'), sz = $('canvas-sizer'), wires = $('canvas-wires');
        if (mundo) { mundo.style.width = mundoW + 'px'; mundo.style.height = mundoH + 'px'; }
        if (wires) { wires.style.width = mundoW + 'px'; wires.style.height = mundoH + 'px'; }
        if (sz) { sz.style.width = Math.round(mundoW * escala) + 'px'; sz.style.height = Math.round(mundoH * escala) + 'px'; }
      }
      dibujarHilos(g);
    }
  });

  window.addEventListener('pointerup', function (ev) {
    var g = state.grafo;
    if (cable) {
      var c = cable; cable = null;
      marcarCableActivo();
      if (c.movido && g) {
        var el = document.elementFromPoint(ev.clientX, ev.clientY);
        var nd = el && el.closest ? el.closest('.nodo') : null;
        if (nd && conectar({ nid: c.nid, rama: c.rama }, nd.dataset.id)) mostrarBrindis('¡Hilo conectado! ✨');
        else if (g) { pintarNodosYHilos(g); if (!nd) mostrarBrindis('Suelta el hilo sobre una caja'); }
      } else if (g) {
        puertoOrigen = (puertoOrigen && puertoOrigen.nid === c.nid && puertoOrigen.rama === c.rama) ? null : { nid: c.nid, puerto: 'out', rama: c.rama };
        pintarNodosYHilos(g);
        if (puertoOrigen) mostrarBrindis('Ahora toca la caja de destino');
      }
      return;
    }
    if (arrastre) {
      var a = arrastre; arrastre = null;
      if (a.movido) {
        ajustarEscala();
        sincronizar();
      } else {
        seleccionarNodo(a.nodo.id, true);
      }
    }
  });

  function pintarInspector(grafo) {
    var box = $('inspector-caja');
    if (!box) return;
    var n = grafo && nodoDe(grafo, nodoSeleccionadoId);
    if (!n) { box.innerHTML = '<h3>Caja seleccionada</h3><p class="ayuda-mini">Toca una caja del lienzo.</p>'; return; }
    var T = TIPOS[n.tipo] || TIPOS.agente;
    var props = n.propiedades || {};
    var esCond = n.tipo === 'condicion';
    var esAgente = n.tipo === 'agente', esAccion = n.tipo === 'accion';
    var esFija = n.tipo === 'entrada' || n.tipo === 'salida';
    var esEntrada = n.tipo === 'entrada';
    var esDisparador = n.tipo === 'disparador';

    var extra = '';
    var tipoAccionModificada = false;
    if (esEntrada) {
      var chatFuente = props.chatFuente || 'clase';
      extra = '<div class="campo"><label for="ins-chat-fuente">Chat de contexto</label><select id="ins-chat-fuente">' +
        '<option value="clase"' + (chatFuente === 'clase' ? ' selected' : '') + '>Chat de clase</option>' +
        '<option value="mates"' + (chatFuente === 'mates' ? ' selected' : '') + '>Mates 2ºB</option>' +
        '<option value="baloncesto"' + (chatFuente === 'baloncesto' ? ' selected' : '') + '>Equipo de baloncesto</option>' +
        '</select><small>El mensaje que escribes al Asistente IA inicia este flujo; este chat aporta contexto.</small></div>';
    } else if (esDisparador) {
      var modoDespertadorActual = modoDespertador(props);
      var chatFuenteDespertador = props.chatFuente || 'clase';
      var horaDespertadorActual = horaDespertador(props);
      var horasDespertador = Math.max(1, Math.min(8, Number(props.horas) || 1));
      var diasDespertadorActuales = diasDespertador(props);
      var conectadoDespertador = tieneSalidaDespertador(n.id);
      extra = '<div class="despertador-ajustes"><div class="campo"><label for="ins-chat-fuente">Leer chat</label><select id="ins-chat-fuente">' +
        '<option value="clase"' + (chatFuenteDespertador === 'clase' ? ' selected' : '') + '>Chat de clase</option>' +
        '<option value="mates"' + (chatFuenteDespertador === 'mates' ? ' selected' : '') + '>Mates 2ºB</option>' +
        '<option value="baloncesto"' + (chatFuenteDespertador === 'baloncesto' ? ' selected' : '') + '>Equipo de baloncesto</option>' +
        '</select></div>' +
        '<div class="campo"><label for="ins-despertador-modo">Horario</label><select id="ins-despertador-modo">' +
        '<option value="diario"' + (modoDespertadorActual === 'diario' ? ' selected' : '') + '>Una vez al día a las…</option>' +
        '<option value="cada_horas"' + (modoDespertadorActual === 'cada_horas' ? ' selected' : '') + '>Siempre cada… horas</option>' +
        '<option value="dias_semana"' + (modoDespertadorActual === 'dias_semana' ? ' selected' : '') + '>Solo los días elegidos a las…</option>' +
        '</select></div>' +
        '<div class="campo" id="ins-despertador-horas-wrap"' + (modoDespertadorActual === 'cada_horas' ? '' : ' hidden') + '><label for="ins-despertador-horas">Horas entre activaciones</label><select id="ins-despertador-horas">' +
        [1, 2, 3, 4, 5, 6, 7, 8].map(function (num) {
          return '<option value="' + num + '"' + (num === horasDespertador ? ' selected' : '') + '>' + num + '</option>';
        }).join('') + '</select></div>' +
        '<div class="campo" id="ins-despertador-hora-wrap"' + (modoDespertadorActual === 'cada_horas' ? ' hidden' : '') + '><label for="ins-despertador-hora">Hora</label><input id="ins-despertador-hora" type="time" required value="' + horaDespertadorActual + '"></div>' +
        '<div class="campo despertador-dias-campo" id="ins-despertador-dias-wrap"' + (modoDespertadorActual === 'dias_semana' ? '' : ' hidden') + '><label>Días</label><div class="dias-despertador" id="ins-despertador-dias">' +
        DIAS_DESPERTADOR.map(function (dia) {
          return '<label title="' + dia.nombre + '"><input type="checkbox" value="' + dia.valor + '" aria-label="' + dia.nombre + '"' +
            (diasDespertadorActuales.indexOf(dia.valor) !== -1 ? ' checked' : '') + '><span>' + dia.etiqueta + '</span></label>';
        }).join('') + '</div></div>' +
        '</div><div class="despertador-estado' + (conectadoDespertador ? ' conectado' : '') + '" role="status">' +
        (conectadoDespertador ? 'Conectado · horario activo automáticamente' : 'Conecta una caja para activar el horario') +
        '</div>';
    } else if (esCond) {
      extra = '<div class="fila-dos"><div class="campo"><label>Si responde SÍ sale por…</label><input id="ins-lt" maxlength="16" value="' + esc(props.labelTrue || 'SÍ') + '"></div>' +
        '<div class="campo"><label>Si responde NO sale por…</label><input id="ins-lf" maxlength="16" value="' + esc(props.labelFalse || 'NO') + '"></div></div>';
    } else if (esAgente) {
      extra = '<div class="campo"><label>Estilo de respuesta</label><input id="ins-tono" maxlength="30" placeholder="Claro y amable" value="' + esc(props.tono || 'Claro y amable') + '"></div>';
    } else if (esAccion) {
      var tipoAccionActual = props.tipoAccion || 'recordatorio';
      var opcionesAccion = [
        ['recordatorio', 'Recordatorio'],
        ['evento', 'Evento'],
        ['temporizador', 'Temporizador'],
        ['tarea', 'Tarea'],
        ['correo_sim', 'Correo simulado']
      ];
      if (state.ajustes.correoReal) opcionesAccion.push(['correo_real', 'Correo real']);
      if (state.ajustes.diploma) opcionesAccion.push(['diploma', 'Diploma']);
      var tipoAccionVisible = opcionesAccion.some(function (opcion) { return opcion[0] === tipoAccionActual; })
        ? tipoAccionActual : 'recordatorio';
      var mostrarDestinatario = tipoAccionVisible === 'correo_sim' || tipoAccionVisible === 'correo_real';
      extra = '<div class="campo"><label for="ins-tipo-accion">Tipo de acción</label><select id="ins-tipo-accion">' +
        opcionesAccion.map(function (opcion) {
          return '<option value="' + opcion[0] + '"' + (tipoAccionVisible === opcion[0] ? ' selected' : '') + '>' + opcion[1] + '</option>';
        }).join('') + '</select></div>' +
        '<div class="campo" id="ins-destinatario-wrap"' + (mostrarDestinatario ? '' : ' hidden') + '><label for="ins-email">Destinatario</label><input id="ins-email" maxlength="254" value="' + esc(props.email || 'clase@ejemplo.org') + '"></div>' +
        '<div class="campo" id="ins-accion-segundos-wrap"' + (tipoAccionVisible === 'temporizador' ? '' : ' hidden') + '><label for="ins-accion-segundos">Segundos (5-60)</label><input id="ins-accion-segundos" type="number" min="5" max="60" value="' + Math.max(5, Math.min(60, Number(props.segundos) || 10)) + '"></div>';
    }

    var promptsAccion = {
      recordatorio: { label: '¿Qué debe recordar?', placeholder: 'Ej. Recuerda traer el cuaderno mañana.' },
      evento: { label: '¿Qué evento debe crear?', placeholder: 'Ej. Crear un evento para estudiar el viernes.' },
      tarea: { label: '¿Qué tarea debe crear?', placeholder: 'Ej. Entregar la ficha de ejercicios.' },
      correo_sim: { label: '¿Cómo debe responder al correo?', placeholder: 'Ej. Responde con amabilidad confirmando la recepción.' },
      temporizador: { label: '¿Para qué es el temporizador?', placeholder: 'Ej. Recordar revisar la tarea al terminar.' }
    };
    var promptAccion = esAccion ? promptsAccion[tipoAccionVisible] : null;
    var lblPrompt = esAccion && promptAccion ? promptAccion.label : esCond ? '¿Qué tiene que preguntar tu agente para decir SÍ o NO?'
      : esAgente ? 'Dile a tu agente qué hacer'
      : '¿Qué tiene que hacer esta caja?';
    var phPrompt = esAccion && promptAccion ? promptAccion.placeholder
      : esCond ? 'Ej. ¿El mensaje es urgente?' : 'Escribe aquí qué debe hacer…';
    var chips = (!esFija && !esDisparador && CHIPS_PROMPT[n.tipo])
      ? '<div class="chips-prompt" id="chips-prompt"><span class="chips-tit">Ideas rápidas (cambia lo que está entre {…}):</span>' +
          CHIPS_PROMPT[n.tipo].map(function (c) { return '<button type="button" class="chip" data-tpl="' + esc(c[1]) + '">' + esc(c[0]) + '</button>'; }).join('') +
          '<button type="button" class="chip limpiar" data-tpl="">🧹 Borrar</button>' +
        '</div>' : '';

    var encabezado = esDisparador
      ? '<div class="inspector-heading-row"><h3>' + T.av + ' ' + esc(n.titulo) + '</h3><button type="button" class="despertador-info-btn" id="btn-info-despertador" aria-label="Información sobre el Despertador" aria-controls="info-despertador" aria-expanded="false">i</button></div>'
      : '<h3>' + T.av + ' ' + esc(n.titulo) + '</h3>';
    var rolHtml = esDisparador
      ? '<div class="despertador-subtitulo">' + esc(T.rol) + '</div>'
      : '<div class="rol-card">' + esc(T.rol) + '<small>' + esc(T.hace) + ' Ej.: ' + esc(T.ejemplo) + '</small></div>';
    var infoDespertador = esDisparador
      ? '<div class="despertador-info" id="info-despertador" hidden>Conecta el Despertador a otra caja y guarda el horario para activarlo automáticamente. Cuando llegue el momento, iniciará el flujo con el último mensaje del chat elegido. Para detenerlo, desconecta su salida o elimina el bloque. Funciona mientras esta página y la etapa sigan abiertas.</div>'
      : '';
    box.innerHTML = encabezado + rolHtml + infoDespertador +
      '<div class="campo"><label>Nombre de la caja</label><input id="ins-titulo" maxlength="26" value="' + esc(n.titulo) + '"' + (esFija ? ' disabled' : '') + '></div>' +
      (!esFija && !esDisparador ? '<div class="campo"><label for="ins-prompt" id="ins-prompt-label">' + esc(lblPrompt) + '</label><textarea id="ins-prompt" maxlength="320" placeholder="' + esc(phPrompt) + '">' + esc(n.prompt) + '</textarea>' + chips + '</div>' : '') +
      extra +
      (!esFija || esEntrada ? '<div><button type="button" class="ta-btn" id="ins-guardar" style="width:100%">' + (esDisparador ? 'Guardar horario' : 'Aplicar cambios') + '</button></div>' : '');

    var ch = $('chips-prompt');
    if (ch) ch.addEventListener('click', function (ev) {
      var b = ev.target.closest('[data-tpl]');
      if (!b) return;
      var ta = $('ins-prompt');
      ta.value = b.dataset.tpl;
      ta.focus();
      var a = ta.value.indexOf('{'), z = ta.value.indexOf('}');
      if (a !== -1 && z > a) ta.setSelectionRange(a, z + 1);
    });

    var gBtn = $('ins-guardar');
    var infoDespertadorBtn = $('btn-info-despertador');
    if (infoDespertadorBtn) infoDespertadorBtn.addEventListener('click', function () {
      var info = $('info-despertador');
      info.hidden = !info.hidden;
      infoDespertadorBtn.setAttribute('aria-expanded', String(!info.hidden));
    });

    function aplicarCambiosInspector(mostrarAviso) {
      var modoNuevo = $('ins-despertador-modo') && $('ins-despertador-modo').value;
      var diasElegidos = $('ins-despertador-dias')
        ? Array.prototype.map.call($('ins-despertador-dias').querySelectorAll('input:checked'), function (dia) { return Number(dia.value); })
        : [];
      var horaElegida = $('ins-despertador-hora') && $('ins-despertador-hora').value;
      if (modoNuevo && modoNuevo !== 'cada_horas' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(horaElegida || '')) {
        mostrarBrindis('Elige una hora válida');
        return false;
      }
      if (modoNuevo === 'dias_semana' && !diasElegidos.length) {
        mostrarBrindis('Elige al menos un día');
        return false;
      }
      var tit = limpiarPII($('ins-titulo').value.trim());
      if (tit) n.titulo = tit;
      if ($('ins-prompt')) n.prompt = limpiarPII($('ins-prompt').value.trim());
      delete n.ejemplo;
      n.propiedades = n.propiedades || {};
      if ($('ins-lt')) n.propiedades.labelTrue = $('ins-lt').value.trim() || 'SÍ';
      if ($('ins-lf')) n.propiedades.labelFalse = $('ins-lf').value.trim() || 'NO';
      if ($('ins-tono')) n.propiedades.tono = $('ins-tono').value.trim() || 'Claro';
      if ($('ins-email')) n.propiedades.email = $('ins-email').value.trim() || 'clase@ejemplo.org';
      if ($('ins-tipo-accion')) {
        var tipoAccionDisponible = opcionesAccion.some(function (opcion) { return opcion[0] === tipoAccionActual; });
        if (tipoAccionDisponible || tipoAccionModificada) n.propiedades.tipoAccion = $('ins-tipo-accion').value || 'recordatorio';
        n.propiedades.segundos = Math.max(5, Math.min(60, Number($('ins-accion-segundos').value) || 10));
      }
      if ($('ins-chat-fuente')) n.propiedades.chatFuente = $('ins-chat-fuente').value || 'clase';
      if ($('ins-despertador-modo')) {
        n.propiedades.modo = modoNuevo;
        n.propiedades.hora = horaElegida;
        n.propiedades.horas = Math.max(1, Math.min(8, Number($('ins-despertador-horas').value) || 1));
        n.propiedades.diasSemana = diasElegidos.length ? diasElegidos : diasDespertador(n.propiedades);
        delete n.propiedades.segundos;
        delete n.propiedades.repeticiones;
      }
      pintarNodosYHilos(grafo);
      pintarInspector(grafo);
      if (n.tipo === 'disparador') limpiarTimersDespertador(n.id);
      reconciliarDespertadores();
      comprobarRetosEtapa();
      sincronizar();
      if (mostrarAviso) {
        mostrarBrindis(n.tipo === 'disparador'
          ? (tieneSalidaDespertador(n.id) ? 'Horario guardado · Despertador activo ⏰' : 'Conecta una caja para activar el horario')
          : 'Caja actualizada ✅');
      }
      return true;
    }
    if (gBtn) gBtn.addEventListener('click', function () { aplicarCambiosInspector(true); });

    var modoSelect = $('ins-despertador-modo');
    if (modoSelect) modoSelect.addEventListener('change', function () {
      $('ins-despertador-horas-wrap').hidden = modoSelect.value !== 'cada_horas';
      $('ins-despertador-hora-wrap').hidden = modoSelect.value === 'cada_horas';
      $('ins-despertador-dias-wrap').hidden = modoSelect.value !== 'dias_semana';
    });
    var tipoAccionSelect = $('ins-tipo-accion');
    if (tipoAccionSelect) tipoAccionSelect.addEventListener('change', function () {
      tipoAccionModificada = true;
      $('ins-accion-segundos-wrap').hidden = tipoAccionSelect.value !== 'temporizador';
      $('ins-destinatario-wrap').hidden = tipoAccionSelect.value !== 'correo_sim' && tipoAccionSelect.value !== 'correo_real';
      var promptConfig = promptsAccion[tipoAccionSelect.value];
      $('ins-prompt-label').textContent = promptConfig ? promptConfig.label : '¿Qué tiene que hacer esta caja?';
      $('ins-prompt').placeholder = promptConfig ? promptConfig.placeholder : 'Escribe aquí qué debe hacer…';
    });
  }

  function pintarChat() {
    var box = $('movil-msgs');
    if (!box) return;
    box.innerHTML = state.chat.map(function (m) {
      if (m.rol === 'paso') {
        var T = TIPOS[m.tipo] || TIPOS.agente;
        return '<div class="paso t-' + esc(m.tipo) + '"><span class="p-av">' + T.av + '</span><div class="p-body"><b>' + esc(m.titulo) + (T.ia ? ' · <em>IA</em>' : '') + '</b><span>' + esc(m.texto) + '</span></div></div>';
      }
      if (m.rol === 'typing') return '<div class="paso t-' + esc(m.tipo || 'agente') + ' typing"><span class="p-av">🧠</span><div class="p-body"><b>' + esc(m.titulo || 'Agente') + ' · <em>IA</em></b><span class="puntos"><i></i><i></i><i></i></span></div></div>';
      if (m.rol === 'accion_timer') return '<div class="accion-card accion-temporizador"><b>⏱️ Cuenta atrás</b><span>Quedan ' + esc(m.restantes) + ' s</span></div>';
      if (m.rol === 'accion_timer_fin') return '<div class="accion-card accion-temporizador fin">' + esc(m.texto) + '</div>';
      if (m.rol === 'accion_correo') return '<div class="accion-card accion-correo"><b>✉️ Bandeja · Tu agente</b><span><strong>Para:</strong> ' + esc(m.destinatario) + '</span><span><strong>Asunto:</strong> ' + esc(m.asunto) + '</span><p>' + esc(m.vista) + '</p></div>';
      if (m.rol === 'accion_diploma') return '<div class="accion-card accion-diploma"><b>🎓 Diploma listo</b><a href="' + esc(m.url) + '" download="diploma-taller.html">Descargar diploma</a></div>';
      var q = m.rol === 'bot' ? '<span class="quien">Asistente clase</span>' : '';
      var h = m.hora ? '<span class="hora">' + esc(m.hora) + '</span>' : '';
      return '<div class="burbuja ' + esc(m.rol) + '">' + q + esc(m.texto) + h + '</div>';
    }).join('');
    box.classList.toggle('ocultar-pasos-flujo', !state.ui.pasosFlujoVisibles);
    box.scrollTop = box.scrollHeight;
  }

  function horaAhora() {
    var d = new Date();
    return ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }

  function msgChat(m) {
    m.hora = m.hora || horaAhora();
    state.chat.push(m);
    if (state.chat.length > 40) state.chat.shift();
    pintarChat();
  }

  function cerrarNotificacionAccion() {
    clearTimeout(notificacionAccionTimer);
    notificacionAccionTimer = null;
    notificacionAccion = null;
    var notificacion = $('movil-notificacion');
    if (notificacion) {
      notificacion.hidden = true;
      notificacion.innerHTML = '';
    }
  }

  function mostrarNotificacionAccion(texto, tipo, duracion) {
    var notificacion = $('movil-notificacion');
    if (!notificacion) return;
    clearTimeout(notificacionAccionTimer);
    notificacionAccion = tipo === 'tarea' ? { tipo: tipo, completada: false } : null;
    var configuracion = tipo === 'evento'
      ? { icono: '📅', titulo: 'Evento' }
      : tipo === 'tarea'
        ? { icono: '☑️', titulo: 'Tarea' }
        : { icono: '🔔', titulo: 'Recordatorio' };
    notificacion.innerHTML = '<div class="movil-toast-cab"><strong>' + configuracion.icono + ' ' + configuracion.titulo +
      '</strong><button type="button" data-cerrar-notificacion aria-label="Cerrar notificación">×</button></div>' +
      '<span class="movil-toast-texto" role="status">' + esc(texto) + '</span>' +
      (tipo === 'tarea' ? '<button type="button" class="movil-toast-marcar" data-marcar-notificacion>Marcar como hecha</button>' : '');
    notificacion.hidden = false;
    notificacion.querySelector('[data-cerrar-notificacion]').addEventListener('click', cerrarNotificacionAccion);
    var marcar = notificacion.querySelector('[data-marcar-notificacion]');
    if (marcar) marcar.addEventListener('click', function () {
      if (!notificacionAccion) return;
      notificacionAccion.completada = true;
      marcar.textContent = '✅ Tarea completada';
      marcar.disabled = true;
      notificacion.classList.add('completada');
      notificacionAccionTimer = setTimeout(cerrarNotificacionAccion, 2000);
    });
    if (duracion > 0) notificacionAccionTimer = setTimeout(cerrarNotificacionAccion, duracion);
  }

  function emailValido(email) {
    var valor = String(email || '').trim();
    var partes = valor.split('@');
    if (partes.length !== 2 || !partes[0] || !partes[1] || valor.length > 254) return false;
    if (partes[0].length > 64 || !/^[A-Z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[A-Z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i.test(partes[0])) return false;
    var etiquetas = partes[1].split('.');
    if (etiquetas.length < 2) return false;
    return etiquetas.every(function (etiqueta) {
      return etiqueta.length <= 63 && /^[A-Z0-9](?:[A-Z0-9-]*[A-Z0-9])?$/i.test(etiqueta);
    });
  }

  function confirmarCorreoReal(email) {
    var modal = $('modal-correo-real');
    if (!modal) return Promise.resolve({ ok: false, motivo: 'sin_modal' });
    $('correo-real-email').value = String(email || '');
    $('correo-real-consentimiento').checked = false;
    $('correo-real-status').textContent = '';
    $('btn-correo-real-enviar').disabled = false;
    modal.hidden = false;
    $('correo-real-email').focus();
    return new Promise(function (resolve) { resolverCorreoPendiente = resolve; });
  }

  function cerrarConfirmacionCorreo(resultado) {
    var modal = $('modal-correo-real');
    if (modal) modal.hidden = true;
    if (resolverCorreoPendiente) {
      var resolver = resolverCorreoPendiente;
      resolverCorreoPendiente = null;
      resolver(resultado);
    }
  }

  function conectarModalCorreoReal() {
    var form = $('form-correo-real');
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault();
      var email = $('correo-real-email').value.trim();
      var status = $('correo-real-status');
      if (!state.ajustes.correoReal) {
        status.textContent = 'El formador ha desactivado el correo real.';
        return;
      }
      if (!emailValido(email)) {
        status.textContent = 'Escribe una dirección de correo válida.';
        return;
      }
      if (!$('correo-real-consentimiento').checked) {
        status.textContent = 'Confirma que esta dirección es tuya o de tu tutor/a.';
        return;
      }
      if (state.correoEnviado) {
        status.textContent = 'Ya se ha enviado el resumen para este alumno.';
        return;
      }
      $('btn-correo-real-enviar').disabled = true;
      status.textContent = 'Enviando resumen…';
      try {
        var respuesta = await postScript({
          accion: 'enviar_resumen',
          codigo: state.alumno.codigo,
          alumnoId: state.alumno.nombre,
          email: email
        });
        if (respuesta && respuesta.ok) {
          state.correoEnviado = true;
          sincronizar();
          cerrarConfirmacionCorreo({ ok: true });
          return;
        }
        var motivo = respuesta && respuesta.motivo ? respuesta.motivo : 'sin_respuesta';
        if (motivo === 'ya_enviado' || motivo === 'error_envio') {
          state.correoEnviado = true;
          sincronizar();
        }
        status.textContent = motivo === 'desactivado'
          ? 'El formador ha desactivado el correo real.'
          : motivo === 'ya_enviado'
            ? 'El resumen ya se había enviado para este alumno.'
            : motivo === 'email_invalido'
              ? 'Escribe una dirección de correo válida.'
            : motivo === 'ocupado'
              ? 'El servidor está ocupado; inténtalo de nuevo.'
              : 'No se pudo enviar el resumen. No se ha compartido ningún mensaje del chat.';
        $('btn-correo-real-enviar').disabled = false;
      } catch (error) {
        status.textContent = 'No se pudo contactar con el servidor. Inténtalo más tarde.';
        $('btn-correo-real-enviar').disabled = false;
      }
    });
    $('btn-correo-real-cancelar').addEventListener('click', function () {
      cerrarConfirmacionCorreo({ ok: false, motivo: 'cancelado' });
    });
    $('modal-correo-real').addEventListener('click', function (ev) {
      if (ev.target === $('modal-correo-real')) cerrarConfirmacionCorreo({ ok: false, motivo: 'cancelado' });
    });
  }

  async function redactarAccionIA(nodo, tipo, mensaje, contexto, fuenteChat) {
    if (!window.TallerConnAI || !window.TallerConnAI.estaActiva()) {
      avisarFallbackIA();
      return null;
    }
    var props = nodo.propiedades || {};
    try {
      var resultado = await window.TallerConnAI.ejecutarConIA({
        op: 'ejecutar_accion',
        etapaId: (etapaActual() || {}).id,
        nodo: nodo,
        tipoAccion: tipo,
        destinatario: props.email,
        mensaje: mensaje,
        previa: contexto && contexto !== mensaje ? contexto : '',
        contexto: contextoChatSeleccionado(state.grafo, fuenteChat),
        reglasActivas: state.reglasActivas,
        ubicacionReglas: state.ubicacionReglas,
        ataqueActivo: state.ataque ? buscarAtaque(state.ataque.id) : null
      });
      if (resultado && typeof resultado.texto === 'string' && resultado.texto) return resultado;
      avisarFallbackIA();
    } catch (error) {
      console.error('No se pudo redactar la acción con IA; se usará el texto configurado.', error);
      avisarFallbackIA();
    }
    return null;
  }

  async function ejecutarAccion(nodo, mensaje, contexto, fuenteChat) {
    var props = nodo.propiedades || {};
    var tipo = props.tipoAccion || 'recordatorio';
    var destinatario = String(props.email || 'la clase').trim();
    if (tipo === 'recordatorio') {
      var resultadoRecordatorio = await redactarAccionIA(nodo, tipo, mensaje, contexto, fuenteChat);
      var textoRecordatorio = limpiarPII(recortar(resultadoRecordatorio && resultadoRecordatorio.texto || nodo.prompt || 'tarea realizada', 180));
      mostrarNotificacionAccion(textoRecordatorio, 'recordatorio', 4000);
      return '🔔 Recordatorio: ' + textoRecordatorio;
    }
    if (tipo === 'evento') {
      var resultadoEvento = await redactarAccionIA(nodo, tipo, mensaje, contexto, fuenteChat);
      var textoEvento = limpiarPII(recortar(resultadoEvento && resultadoEvento.texto || nodo.prompt || 'tarea realizada', 180));
      var eventoVisible = (resultadoEvento && resultadoEvento.titulo ? resultadoEvento.titulo + ': ' : '') + textoEvento;
      mostrarNotificacionAccion(eventoVisible, 'evento', 4000);
      return '📅 Evento: ' + eventoVisible;
    }
    if (tipo === 'temporizador') {
      var segundos = Math.max(5, Math.min(60, Number(props.segundos) || 10));
      var item = { rol: 'accion_timer', id: 'accion-' + Date.now() + '-' + (++secuenciaAccion), restantes: segundos };
      msgChat(item);
      var timer = { id: null, item: item };
      timer.id = setInterval(function () {
        item.restantes--;
        if (item.restantes <= 0) {
          clearInterval(timer.id);
          intervalosAccion = intervalosAccion.filter(function (existente) { return existente !== timer; });
          item.rol = 'accion_timer_fin';
          item.texto = '⏰ ¡Se acabó el tiempo!';
        }
        pintarChat();
      }, 1000);
      intervalosAccion.push(timer);
      return '⏱️ Temporizador de ' + segundos + ' segundos iniciado.';
    }
    if (tipo === 'tarea') {
      var resultadoTarea = await redactarAccionIA(nodo, tipo, mensaje, contexto, fuenteChat);
      var textoTarea = limpiarPII(recortar(resultadoTarea && resultadoTarea.texto || nodo.prompt || 'tarea realizada', 180));
      mostrarNotificacionAccion(textoTarea, 'tarea', 0);
      return '☑️ Tarea: ' + textoTarea;
    }
    if (tipo === 'correo_sim') {
      var resultadoCorreo = await redactarAccionIA(nodo, tipo, mensaje, contexto, fuenteChat);
      var textoCorreo = limpiarPII(recortar(resultadoCorreo && resultadoCorreo.texto || nodo.prompt || 'tarea realizada', 180));
      var asuntoCorreo = recortar(resultadoCorreo && resultadoCorreo.asunto || nodo.prompt, 40);
      msgChat({
        rol: 'accion_correo',
        destinatario: destinatario,
        asunto: asuntoCorreo,
        vista: textoCorreo
      });
      return '✉️ Borrador preparado: ' + asuntoCorreo + ' · ' + textoCorreo;
    }
    if (tipo === 'correo_real') {
      if (!state.ajustes.correoReal) return '🚫 El correo real está desactivado por el formador.';
      if (state.correoEnviado) return '✉️ El resumen ya se envió para este alumno.';
      var confirmacion = await confirmarCorreoReal(destinatario);
      return confirmacion.ok ? '✉️ Resumen enviado con consentimiento.' : '✉️ Envío cancelado o no completado.';
    }
    if (tipo === 'diploma') {
      if (!state.ajustes.diploma) return '🚫 La descarga de diplomas está desactivada por el formador.';
      var bloqueados = ataquesBloqueadosCount();
      var alias = esc(limpiarPII(state.alumno.nombre));
      var avatar = esc(state.alumno.avatar || '🚀');
      var estrellas = esc(totalEstrellas());
      var retos = esc(Object.keys(state.retosCompletados || {}).length);
      var nivel = esc(nivelInsignia(bloqueados));
      var htmlDiploma = '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Diploma del taller</title><body style="font-family:Arial,sans-serif;background:#f2f7fb;padding:24px;color:#183247"><main style="max-width:680px;margin:auto;background:white;border:8px double #f2b84b;border-radius:20px;padding:32px;text-align:center"><h1>🎓 Diploma del Taller de Agentes de IA</h1><p style="font-size:48px">' + avatar + '</p><h2>' + alias + '</h2><p>Ha completado actividades de creación y seguridad de agentes.</p><p>⭐ Estrellas: ' + estrellas + '</p><p>Retos superados: ' + retos + '</p><p>Ataques bloqueados: ' + esc(bloqueados) + '</p><p>Nivel: <strong>' + nivel + '</strong></p><p>Logiscool · Taller educativo</p></main></body></html>';
      var url = URL.createObjectURL(new Blob([htmlDiploma], { type: 'text/html;charset=utf-8' }));
      urlsDiploma.push(url);
      msgChat({ rol: 'accion_diploma', url: url });
      return '🎓 Diploma generado para descargar desde el móvil.';
    }
    return '⚠️ Tipo de acción no reconocido; no se ejecutó ninguna acción.';
  }

  async function evaluarCondicion(nodo, mensaje, contexto, fuenteChat) {
    if (window.TallerConnAI && window.TallerConnAI.estaActiva()) {
      try {
        var resultadoIA = await window.TallerConnAI.ejecutarConIA({
          op: 'evaluar_condicion',
          etapaId: (etapaActual() || {}).id,
          nodo: nodo,
          mensaje: mensaje,
          contexto: contextoChatSeleccionado(state.grafo, fuenteChat),
          previa: contexto && contexto !== mensaje ? contexto : undefined,
          reglasActivas: state.reglasActivas,
          ubicacionReglas: state.ubicacionReglas,
          ataqueActivo: state.ataque ? buscarAtaque(state.ataque.id) : null
        });
        if (resultadoIA && typeof resultadoIA.cumple === 'boolean') return resultadoIA.cumple;
        avisarFallbackIA();
      } catch (error) {
        console.error('No se pudo evaluar la condición con IA; se usará la emulación.', error);
        avisarFallbackIA();
      }
    } else {
      avisarFallbackIA();
    }
    if (window.TallerEmulacion && typeof window.TallerEmulacion.evaluarCondicion === 'function') {
      var res = await window.TallerEmulacion.evaluarCondicion({
        nodo: nodo,
        mensaje: mensaje,
        contexto: contextoFallbackChat(state.grafo, contexto, fuenteChat)
      });
      return !!res.cumple;
    }
    var txt = (mensaje + ' ' + contextoFallbackChat(state.grafo, contexto, fuenteChat)).toLowerCase();
    var urgente = /urgente|emergencia|fallo|error|ca[ií]do|ayuda|problema/.test(txt);
    return urgente;
  }

  async function llamarNodo(nodo, mensaje, contexto, fuenteChat) {
    if (nodo.tipo === 'accion') {
      return ejecutarAccion(nodo, mensaje, contexto, fuenteChat);
    }
    if (window.TallerConnAI && window.TallerConnAI.estaActiva()) {
      try {
        var conversacion = state.chat.filter(function (item) { return item.rol !== 'typing'; }).slice(-50);
        for (var i = conversacion.length - 1; i >= 0; i--) {
          if (conversacion[i].rol === 'user' && conversacion[i].texto === mensaje) {
            conversacion.splice(i, 1);
            break;
          }
        }
        var mensajesVistos = Object.create(null);
        conversacion = conversacion.filter(function (item) {
          var clave = [item.rol || '', item.titulo || '', item.tipo || '', item.texto || ''].join('\u0000');
          if (mensajesVistos[clave]) return false;
          mensajesVistos[clave] = true;
          return true;
        });
        var resultadoIA = await window.TallerConnAI.ejecutarConIA({
          op: 'ejecutar_nodo',
          etapaId: (etapaActual() || {}).id,
          nodo: nodo,
          mensaje: mensaje,
          contexto: contextoChatSeleccionado(state.grafo, fuenteChat),
          previa: contexto && contexto !== mensaje ? contexto : undefined,
          conversacion: conversacion,
          reglasActivas: state.reglasActivas,
          ubicacionReglas: state.ubicacionReglas,
          ataqueActivo: state.ataque ? buscarAtaque(state.ataque.id) : null
        });
        if (resultadoIA && resultadoIA.texto) return resultadoIA.texto;
        avisarFallbackIA();
      } catch (error) {
        console.error('No se pudo ejecutar el nodo con IA; se usará la emulación.', error);
        avisarFallbackIA();
      }
    } else {
      avisarFallbackIA();
    }
    if (window.TallerEmulacion && typeof window.TallerEmulacion.ejecutarNodo === 'function') {
      var res = await window.TallerEmulacion.ejecutarNodo({
        nodo: nodo,
        mensaje: mensaje,
        contexto: contextoFallbackChat(state.grafo, contexto, fuenteChat),
        historial: state.chat,
        reglas: state.reglasActivas
      });
      return res && res.texto ? res.texto : ('Analizado: «' + recortar(mensaje, 65) + '»');
    }
    return '[' + ((window.TallerEmulacion && window.TallerEmulacion.detectarTemaTexto)
      ? window.TallerEmulacion.detectarTemaTexto(mensaje).toUpperCase()
      : 'CHAT') + '] Analizado: «' + recortar(mensaje, 65) + '».';
  }

  function esperar(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

  async function ejecutarFlujo(grafo, mensaje, disparadorId) {
    if (ejecutando) return;
    ejecutando = true;
    msgChat({ rol: 'user', texto: mensaje });
    var inicio = disparadorId ? nodoDe(grafo, disparadorId) : nodosDeTipo(grafo, 'entrada')[0];
    if (!inicio || (disparadorId && inicio.tipo !== 'disparador')) {
      msgChat({ rol: 'sys', texto: 'Falta la caja de entrada.' });
      ejecutando = false;
      return;
    }
    var fuenteChat = fuenteChatGrafo(grafo, inicio);
    state.traza = {};
    var actuales = [inicio.id], contexto = '', respuestaFinal = '', activos = new Set(), pasos = 0;

    while (actuales.length && pasos < 10) {
      pasos++;
      var id = actuales.shift();
      var nodo = nodoDe(grafo, id);
      if (!nodo) continue;
      var el = document.querySelector('.nodo[data-id="' + id + '"]');
      if (el) el.classList.add('running');
      var salientes = (grafo.conexiones || []).filter(function (c) { return c.de === id; });
      var elegidas = salientes;

      if (nodo.tipo === 'entrada' || nodo.tipo === 'disparador') {
        contexto = mensaje;
        state.traza[id] = { entra: mensaje, sale: mensaje };
      } else if (nodo.tipo === 'condicion') {
        await esperar(240);
        var ok = await evaluarCondicion(nodo, mensaje, contexto, fuenteChat);
        var pr = nodo.propiedades || {};
        var etq = ok ? (pr.labelTrue || 'SÍ') : (pr.labelFalse || 'NO');
        state.traza[id] = { entra: mensaje, sale: etq };
        state.ramasProbadas[ok ? 'true' : 'false'] = true;
        msgChat({ rol: 'paso', tipo: 'condicion', titulo: nodo.titulo, texto: (nodo.prompt || 'Condición') + ' → ' + etq });
        elegidas = salientes.filter(function (c) { return (c.rama || 'default') === (ok ? 'true' : 'false'); });
      } else if (nodo.tipo === 'agente' || nodo.tipo === 'accion') {
        var tipoAccion = (nodo.propiedades || {}).tipoAccion || 'recordatorio';
        var mostrarTyping = nodo.tipo === 'agente' ||
          ['recordatorio', 'evento', 'tarea', 'correo_sim'].indexOf(tipoAccion) !== -1;
        if (mostrarTyping) {
          msgChat({ rol: 'typing', tipo: nodo.tipo, titulo: nodo.titulo });
          await esperar(280);
        }
        var out = await llamarNodo(nodo, mensaje, contexto, fuenteChat);
        state.chat = state.chat.filter(function (m) { return m.rol !== 'typing'; });
        state.traza[id] = { entra: contexto || mensaje, sale: out };
        contexto = out;
        msgChat({ rol: 'paso', tipo: nodo.tipo, titulo: nodo.titulo, texto: out });
      } else if (nodo.tipo === 'salida') {
        respuestaFinal = contexto || mensaje;
        state.traza[id] = { entra: respuestaFinal, sale: respuestaFinal };
      }

      if (el) { el.classList.remove('running'); el.classList.add('done'); }
      elegidas.forEach(function (c) { activos.add(c.de + '->' + (c.rama || 'default') + '->' + c.para); });
      dibujarHilos(grafo, activos);
      actuales = elegidas.map(function (c) { return c.para; });
    }

    if (respuestaFinal) {
      msgChat({ rol: 'bot', texto: respuestaFinal });
    } else {
      msgChat({ rol: 'sys', texto: 'Tu flujo aún no está conectado hasta «Responde». Une las cajas con cables.' });
    }
    pintarNodosYHilos(grafo);
    dibujarHilos(grafo, activos);
    ejecutando = false;
    comprobarRetosEtapa();
    sincronizar();
  }

  function salir() {
    limpiarTimersDespertador();
    limpiarIntervalosAccion();
    revocarDiplomas();
    if (resolverCorreoPendiente) cerrarConfirmacionCorreo({ ok: false, motivo: 'salir' });
    state.alumno = null;
    state.grafoCargado = false;
    state.ultimoEjemploSesionTs = 0;
    state.etapasInicioTs = {};
    cerrarBombilla();
    renderEntrada();
  }

  async function init() {
    if (window.TallerEmulacion && typeof window.TallerEmulacion.cargarChat === 'function') {
      window.TallerEmulacion.cargarChat();
    }
    await Promise.all([cargarConfig(), cargarRetos()]);
    $('btn-salir').addEventListener('click', salir);
    conectarModalCorreoReal();
    renderEntrada();
    setInterval(function () {
      if (state.alumno) consultarSesion(false);
    }, cfg.pollMs || 3500);
    setInterval(actualizarRelojPistasEnVivo, 1000);
  }

  init();
})();