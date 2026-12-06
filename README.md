# Taller de Agentes de IA

Aplicación web educativa para un taller práctico de 35 minutos en el que cada
alumno diseña, prueba y protege un asistente para el chat de clase. El recorrido
enseña a construir flujos con nodos, tomar decisiones y tratar mensajes,
documentos y metadatos como datos no confiables.

## Vistas y recorrido

- `index.html`: presentación del taller, acceso a las vistas y configuración
  opcional de la conexión con IA.
- `alumno.html`: experiencia individual. El alumnado construye un flujo visual,
  lo prueba en un chat simulado y aplica reglas de seguridad frente a cinco
  ataques didácticos.
- `profesor.html`: control de la sesión, etapas, pausa, ataques y seguimiento
  del progreso de los alumnos, con permisos por sesión para correo real y
  diplomas y ejemplos de diagramas.
- `retos.json`: etapas, encuestas, retos, reglas, ataques y guion docente.

La sesión se organiza en cinco etapas: misión, construcción del agente, toma de
decisiones, defensa ante ataques y cierre. El flujo del alumno admite nodos de
entrada, Despertador, agente, condición, acción y salida.

## Arquitectura

- Frontend estático en HTML, CSS y JavaScript, sin proceso de compilación.
- `emulacion.js` ofrece respuestas y evaluación local a partir del chat de
  ejemplo de `chat.json`.
- `connAI.js` permite, de forma opcional, conectar los nodos de agente y evaluar
  condiciones con Gemini u otro proveedor compatible configurando su endpoint.
  Si la API falla o alcanza su cuota, la aplicación recurre a la emulación.
- `alumno.js` ya orquesta internamente el recorrido completo del flujo: inicia
  la ejecución desde Entrada o Despertador, atraviesa agentes, condiciones y
  acciones, sigue las ramas SÍ/NO y termina en la salida del chat simulado.
- `profesor.js` y `Code.gs` coordinan el estado de sesión: etapas, pausa,
  permisos, ataques, ejemplos, progreso y sincronización con Google Apps
  Script.
- `Code.gs` implementa el backend de Google Apps Script para sincronizar la
  sesión del formador y el progreso de los alumnos. `config.json` proporciona
  la URL del servicio, el código de sesión inicial y el intervalo de consulta.
- `config.js` define los valores predeterminados de la conexión de IA y carga
  `config.json`.

Las acciones se ejecutan localmente en el móvil simulado: recordatorios,
eventos, temporizadores, tareas, correos simulados y diplomas descargables. El
correo real y los diplomas requieren activación del formador; el envío requiere
confirmación del alumno y solo envía un resumen fijo, nunca mensajes del chat.
La conexión con Make o n8n queda como una posible ampliación demostrativa para
el taller. La aplicación ya dispone de un contrato de webhooks en
`TallerEmulacion.configurar()` y puede sustituir respuestas locales por un
proveedor externo, pero esas plataformas no son necesarias para ejecutar el
flujo ni para la experiencia didáctica actual.

## Ejecución local

Sirve la carpeta desde un servidor HTTP local para que el navegador pueda
cargar los archivos JSON y realizar las peticiones del backend. Por ejemplo,
desde esta carpeta:

```powershell
python -m http.server 8000
```

Abre `http://localhost:8000` en el navegador. Para probar la sincronización,
abre la vista de formador y la de alumno con el mismo código de sesión (por
defecto, `AGENTE1`).

## Configuración

1. Configura y despliega `Code.gs` como aplicación web de Google Apps Script.
2. Introduce la URL desplegada en `appsScriptUrl` en `config.json`.
3. Para habilitar un proveedor de IA, utiliza los controles de conexión de la
   portada e indica proveedor, modelo, endpoint y credencial necesarios. La
   conexión está desactivada de forma predeterminada.

La conexión a IA se realiza desde el navegador y la configuración se guarda en
el almacenamiento local del navegador. No introduzcas credenciales reales ni
datos personales en una versión pública: para producción, utiliza un backend
seguro que proteja las claves y aplique controles de acceso.

## Mapa de archivos

| Archivo | Objetivo y contenido |
|---|---|
| `.gitignore` | Excluye archivos `.gs` y `.env` del control de versiones. `Code.gs` puede estar presente localmente aunque Git lo ignore. |
| `README.md` | Explica el propósito, la arquitectura, la configuración, la ejecución local y el índice de archivos y funciones. |
| `index.html` | Portada del taller, acceso a las vistas de alumno y formador, y controles de configuración de IA. Incluye la selección de cómo abrir cada vista. |
| `alumno.html` | Estructura base de la vista del alumno: cabecera, área de aplicación, avisos, pistas, consentimiento de correo y lienzo de celebración. Carga los módulos de configuración, IA, emulación y alumno. |
| `alumno.js` | Lógica de la experiencia individual: etapas, retos, editor visual, chats de prueba, acciones, seguridad, sincronización y persistencia local. |
| `profesor.html` | Estructura base del panel docente: sesión, etapas, acciones, métricas, lista de alumnos y modal de detalle. |
| `profesor.js` | Control de sesión del formador, avance y pausa, ataques, permisos, ejemplos de flujo, progreso y exportación. |
| `styles.css` | Hoja de estilos compartida por portada, alumno y formador; define componentes, estados y adaptación a distintos tamaños de pantalla. |
| `config.js` | Define valores predeterminados de IA y carga `config.json` en `TALLER_CONFIG_READY`. No declara funciones con nombre; usa callbacks de promesas para cargar y gestionar errores. |
| `config.json` | Configuración de despliegue: URL de Apps Script, código de sesión inicial e intervalo de consulta. |
| `connAI.js` | API `TallerConnAI`: conexión opcional a proveedores compatibles, preparación de contexto, caché y gestión de fallback/cooldown. |
| `emulacion.js` | API `TallerEmulacion`: búsqueda y clasificación local sobre el corpus, generación de respuestas y evaluación de condiciones, con posibilidad de proveedor externo. |
| `Code.gs` | Backend de Google Apps Script: acciones HTTP, almacenamiento de sesiones y alumnos en hojas de cálculo, métricas y envío autorizado de resúmenes. |
| `retos.json` | Contenido didáctico editable: etapas, guion docente, encuestas, retos, pistas, reglas de seguridad y ataques. |
| `chat.json` | Corpus de mensajes ficticios del chat de clase, con autor, rol, hora, tema y texto para la emulación. |

### Funciones de `index.html`

El script integrado en la portada contiene estas funciones con nombre:

- `pintarConfigIA(config)`: muestra los valores actuales de conexión con IA en los controles.
- `guardarConfigIA()`: lee los controles y guarda la configuración mediante `TallerConnAI`.
- `abrir(btn)`: prepara y muestra el diálogo para elegir dónde abrir una vista.
- `cerrar()`: cierra el diálogo y devuelve el foco al botón que lo abrió.

### Funciones de `alumno.js`

Se describen las funciones con nombre, incluidas las auxiliares anidadas. Los callbacks anónimos de eventos se resumen en la función que los registra.

**Datos, ejemplos y utilidades**

- `bancoVacio()`: crea un banco de retos vacío como valor de reserva.
- `insertarEjemploSolicitado(evento)`: añade al grafo un ejemplo pedido por el formador sin reemplazar el trabajo existente.
- `nuevoNodo(tipo, titulo, x, yNodo, prompt, propiedades)`: crea y añade un nodo del ejemplo solicitado.
- `insertarEjemplosSolicitados(eventos)`: aplica las solicitudes de ejemplo recibidas para la sesión.
- `desplazarLienzoAlEjemplo(info)`: desplaza el lienzo hasta el ejemplo recién añadido.
- `grafoBaseVacio()`: devuelve el grafo inicial con nodos de entrada y salida.
- `grafoEjemploCompleto()`: construye el flujo de muestra usado en la actividad de seguridad.
- `$(id)`: obtiene un elemento del documento por su identificador.
- `esc(s)`: escapa caracteres HTML para mostrar texto de forma segura.
- `recortar(s, n)`: limita la longitud de un texto.
- `tieneHuecos(txt)`: detecta marcadores de plantilla pendientes `{…}`.
- `limpiarPII(s)`: oculta correos y teléfonos en texto del alumno y avisa de ello.
- `etapasLista()`: obtiene las etapas cargadas o la lista disponible.
- `etapaActual()`: devuelve los datos de la etapa activa.
- `reglasCatalogo()`: devuelve el catálogo de reglas de seguridad.
- `ataquesCatalogo()`: devuelve el catálogo de ataques.
- `buscarAtaque(id)`: encuentra un ataque por su identificador.

**Temporización, pistas y recompensas**

- `limpiarTimersDespertador(nodoId)`: cancela los temporizadores del Despertador, opcionalmente para un nodo.
- `limpiarIntervalosAccion()`: detiene temporizadores de acciones y cierra notificaciones activas.
- `revocarDiplomas()`: libera las URL temporales de diplomas descargables.
- `claveEtapaTiempo(idx)`: genera la clave de almacenamiento del inicio de una etapa.
- `asegurarInicioEtapa(idx, tsForzado)`: fija o recupera el instante de inicio de la etapa.
- `msRestantesPistas()`: calcula cuánto falta para desbloquear pistas.
- `pistasDesbloqueadas()`: indica si ya se pueden consultar las pistas guiadas.
- `formatearTiempoRestante(ms)`: presenta el tiempo restante como minutos y segundos.
- `htmlBotonPista(clave, idxTipo, etiquetaDesbloqueada)`: genera el botón de pista bloqueado o disponible.
- `htmlBloqueoPasosGuiados()`: genera el aviso y la cuenta atrás de los pasos guiados.
- `actualizarRelojPistasEnVivo()`: actualiza la cuenta atrás y desbloquea las pistas al vencer.
- `totalEstrellas()`: suma las estrellas obtenidas.
- `refrescarEstrellas(animar)`: actualiza el marcador de estrellas y, si procede, su animación.
- `avisarFallbackIA()`: informa una sola vez cuando la conexión de IA pasa a emulación.
- `mostrarBrindis(texto, bonus)`: muestra un aviso breve y opcionalmente una recompensa.
- `lanzarFiesta()`: anima la celebración de un logro.
- `frame(now)`: actualiza cada fotograma de la animación de celebración.
- `cerrarBombilla()`: cierra el panel emergente de una pista.
- `registrarPista(clave)`: registra el uso de una pista.
- `abrirBombilla(btnEl, bombillaObj, clave)`: muestra el contenido de una pista junto al botón.

**Configuración, almacenamiento y sincronización**

- `cargarConfig()`: carga la configuración del taller desde `config.json`.
- `cargarRetos()`: carga `retos.json` y muestra un aviso si no está disponible.
- `postScript(bodyObj, ms)`: envía una petición al backend con límite de tiempo.
- `claveLocal()`: obtiene la clave local asociada al alumno y a la sesión.
- `extraPayload()`: prepara el progreso adicional que se guarda y sincroniza.
- `aplicarExtra(ex)`: incorpora al estado local el progreso previamente guardado.
- `guardarLocal()`: persiste grafo y progreso en el almacenamiento del navegador.
- `normalizarTitulosBase(g)`: convierte títulos antiguos de entrada y salida a los actuales.
- `cargarLocal()`: recupera el estado persistido del alumno.
- `sincronizar()`: guarda localmente y programa el envío diferido al backend.
- `enviarSync()`: envía el grafo y el progreso del alumno a Apps Script.
- `consultarSesion(silencioso)`: consulta el estado de sesión y actualizaciones del formador.
- `parsearAtaqueSesion(rawAtaque)`: valida y normaliza el ataque recibido desde el servidor.
- `aplicarSesion(d, silencioso)`: incorpora etapa, permisos, pausa, ataques y ejemplos al estado.
- `aplicarPausa()`: refleja en la interfaz si la sesión está pausada.

**Grafo y comprobación de retos**

- `nodosDeTipo(g, t)`: filtra los nodos del grafo por tipo.
- `nodoDe(g, id)`: busca un nodo por identificador.
- `hijosDe(g, id)`: devuelve los nodos conectados desde un nodo.
- `alcanzaTipo(g, desde, tipo)`: comprueba si se alcanza un nodo de cierto tipo.
- `existeCamino(g, tipoDe, tipoA)`: verifica un camino entre tipos de nodo.
- `contarPalabras(s)`: cuenta las palabras de un texto.
- `esPromptPropioValido(texto, minPalabras)`: valida que las instrucciones sean propias y completas.
- `ataquesBloqueadosCount()`: cuenta los ataques bloqueados.
- `grafoSinEjemplo(g)`: excluye del análisis los nodos añadidos como ejemplos.
- `evaluarComprueba(comp)`: evalúa si se cumple una condición de reto.
- `pasosDeComprueba(comp)`: desglosa una condición de reto en pasos verificables.
- `htmlPasosEstado(comp)`: renderiza el progreso de esos pasos o el bloqueo temporal.
- `siguienteMiniReto(et)`: obtiene el siguiente mini-reto pendiente.
- `comprobarRetosEtapa()`: valida retos, entrega estrellas y actualiza la interfaz.
- `actualizarMarcasEnSitio(et)`: actualiza el estado de los retos sin reconstruir toda la etapa.
- `htmlBancoMiniRetos(et)`: genera las tarjetas de reto principal y mini-retos.
- `alternarRetoAside(forzar)`: abre o cierra el panel lateral de retos.
- `htmlRetoSuperiorYOverlay(et, extraAccionesHtml)`: construye el encabezado del reto y su panel lateral.
- `engancharBombillas(cont)`: conecta botones de pistas y controles del panel de retos.
- `maquetarReto()`: organiza el contenido de etapa junto al panel lateral de retos.

**Protección y ataques**

- `puntoEsperadoRegla(reglaId)`: devuelve los tipos de bloque donde puede aplicarse una regla.
- `etiquetaPuntoFlujo(pid, g)`: obtiene el nombre legible de un bloque o punto de defensa.
- `reglaActiva(id)`: comprueba si una regla está activada.
- `destinosDeRegla(id)`: normaliza los puntos del flujo asignados a una regla.
- `asignarReglaABloque(reglaId, bloqueId)`: añade un bloque como destino de una regla.
- `reglaValidada(reglaId)`: comprueba si una regla ya bloqueó un ataque asociado.
- `reglasEnNodo(nodo, ub)`: obtiene las reglas activas aplicables a un nodo.
- `puntoValidoParaRegla(reglaId, puntoElegido, g)`: valida la ubicación elegida para una regla.
- `etiquetasPuntosFlujo(puntos, g)`: convierte destinos técnicos en etiquetas para la interfaz.
- `tieneEtapasPreviasCompletadas()`: determina si el alumno ya construyó un flujo propio.
- `grafoParaProtege()`: decide si la etapa de seguridad muestra el grafo del alumno o el ejemplo.
- `resolverAtaqueLocal(atq, gContexto)`: evalúa si las defensas del flujo bloquean un ataque.
- `ajustarEscalaProtege()`: adapta el lienzo de protección al tamaño disponible.
- `calcularRecorridoAtaque(grafo)`: calcula qué nodos y conexiones recorre el ataque.
- `pintarFlujoProtegeReal(grafo, ataqueFallido)`: dibuja el flujo y marca defensas y recorrido del ataque.
- `seleccionarBloqueProteccion(id, grafo)`: selecciona un bloque para configurar sus reglas.
- `htmlMensajeAtaque(atq, revelar)`: presenta el mensaje y los adjuntos del ataque.
- `conMarca(txt)`: escapa el texto y resalta la inyección cuando se revela.
- `cerrar()`: cierra la tarjeta de adjunto que se está componiendo en el mensaje de ataque.
- `renderPresentacionMinimoPrivilegio(et)`: muestra la introducción a la etapa de seguridad.
- `renderProtege(et)`: genera el ejercicio interactivo de ataques y reglas.

**Chats, Despertador y etapas**

- `fuenteChatGrafo(grafo, nodoFuente)`: resuelve el chat seleccionado en entrada o Despertador.
- `nombreChatFuente(fuente)`: devuelve el nombre visible de un chat simulado.
- `mensajesChatFuente(fuente)`: obtiene los mensajes del chat simulado seleccionado.
- `contextoChatSeleccionado(grafo, fuente)`: formatea los últimos mensajes del chat como contexto.
- `ultimoMensajeChat(grafo, nodoFuente)`: devuelve el último mensaje del chat elegido.
- `contextoFallbackChat(grafo, contexto, fuente)`: adapta el contexto para el motor de emulación.
- `modoDespertador(props)`: normaliza el modo de horario del Despertador.
- `horaDespertador(props)`: valida y devuelve la hora configurada.
- `diasDespertador(props)`: valida y normaliza los días seleccionados.
- `proximaActivacionDespertador(props, desde)`: calcula la próxima activación.
- `resumenFuenteNodo(nodo, grafo)`: resume el propósito y origen de datos de un nodo.
- `programarDespertador(nodo)`: programa una activación según el horario y las conexiones.
- `activar()`: procesa el disparo, lee el último mensaje y ejecuta el flujo.
- `programarSiguiente(desde)`: agenda la siguiente activación periódica.
- `tieneSalidaDespertador(nodoId)`: comprueba si el Despertador tiene una conexión de salida.
- `tieneTimerDespertador(nodoId)`: indica si el nodo ya tiene un temporizador activo.
- `reconciliarDespertadores()`: mantiene timers solo para Despertadores conectados y permitidos.
- `htmlChatGrupoMock()`: renderiza la vista simulada del chat de clase.
- `nombreAleatorio()`: genera un alias ficticio para el acceso del alumno.
- `actualizarCabecera()`: actualiza alias, avatar, estrellas y etapa en la cabecera.
- `renderEntrada(errorMsg)`: muestra el acceso, valida el alias y restaura el progreso del alumno.
- `render()`: selecciona y dibuja la vista correspondiente a la etapa actual.
- `bannerPausaHtml()`: genera el aviso de pausa del formador.
- `cabeceraEtapaHtml(et, mostrarObjetivo)`: genera título, identificador y objetivo de etapa.
- `htmlBloqueEstiloNodo(cfgNodo)`: crea una representación visual de un tipo de nodo.
- `renderMision(et)`: muestra la misión y gestiona las respuestas de sus encuestas.

**Cierre y editor del flujo**

- `firmaDatosCierre()`: serializa los datos usados para detectar cambios del podio.
- `calcularPuestoCierre()`: obtiene la posición del alumno en el podio.
- `calcularPorcentajeClaseCierre()`: calcula el porcentaje de la clase superado.
- `nivelInsignia(blq)`: asigna un nivel según los ataques bloqueados.
- `htmlMarcadorCierre()`: genera el resumen final de logros y nivel.
- `actualizarMarcadorCierre()`: refresca el marcador de cierre ya renderizado.
- `renderCierre(et)`: muestra conclusiones, herramientas, encuesta y resultados finales.
- `alternarChipsOverlay(forzar)`: muestra u oculta sugerencias de mensajes para probar.
- `miniFormaHtml(tipo)`: genera el icono de una pieza de la paleta.
- `botonPiezaHtml(tipo, nombre)`: crea el botón para añadir una pieza al flujo.
- `renderCanvasEtapa(et)`: dibuja el editor, la paleta, el inspector y el chat de prueba.
- `motivoInvalido(origenId, destId)`: explica por qué dos nodos no se pueden conectar.
- `origenCableId()`: obtiene el nodo de origen de una conexión en curso.
- `marcarCableActivo()`: resalta origen y destinos válidos durante la conexión.
- `aplicarResalte()`: resalta nodos relacionados al pasar el cursor o seleccionar.
- `ordenarFlujo()`: reorganiza visualmente los nodos según sus conexiones.
- `colocar(lista, x, centro)`: ubica una columna de nodos alrededor de un centro vertical.
- `ordenEjecucion(g)`: ordena los nodos alcanzables desde entrada y Despertador.
- `avisoNodo(g, n, mapa)`: determina avisos de configuración o conexiones incompletas.
- `htmlNodo(n)`: genera el HTML de un nodo y sus puertos, trazas y avisos.
- `pintarNodosYHilos(grafo)`: dibuja nodos y conexiones del lienzo.
- `coordsSalida(n, rama)`: calcula el punto de salida de un nodo o rama.
- `defsFlechas(pref)`: genera marcadores SVG para flechas de conexión.
- `flechaDe(cls)`: elige el color de flecha según su estado.
- `trazoCurva(x1, y1, x2, y2)`: genera la curva SVG de una conexión.
- `dibujarHilos(grafo, activos)`: dibuja conexiones y resalta las que se ejecutan.
- `recalcularLimitesMundo(w, s, hWrap)`: ajusta el tamaño lógico del lienzo.
- `aplicarZoom(nuevoZoom)`: aplica un nivel de zoom dentro de los límites permitidos.
- `ajustarEscala()`: calcula escala y dimensiones del lienzo según pantalla y contenido.
- `centrarCanvas()`: centra la vista en el conjunto de nodos.
- `vigilarTamano()`: observa cambios de tamaño para recalcular la escala.
- `logico(ev)`: transforma coordenadas del puntero a coordenadas del lienzo.
- `seleccionarNodo(id, abrirCaja)`: selecciona un nodo y, si se solicita, abre su inspector.
- `conectar(origen, destId)`: valida y guarda una conexión entre dos nodos.
- `borrarNodo(id)`: elimina un nodo y sus conexiones asociadas.
- `anadirNodo(tipo)`: crea una pieza nueva en el lienzo con valores predeterminados.
- `alternarPanel(cual)`: pliega o despliega la paleta o el panel de chat.
- `aplicarVistaMovil(vista)`: cambia entre bandeja, chat de clase y asistente.
- `cambiarVistaMovil(vista)`: cambia la vista móvil y sincroniza el estado.
- `alternarPasosFlujo()`: muestra u oculta los pasos del flujo en el chat de prueba.
- `conectarEventosCanvas(et, grafo)`: registra interacciones de editor, chat y controles.

**Inspector, acciones y ejecución**

- `pintarInspector(grafo)`: construye los campos editables del nodo seleccionado.
- `aplicarCambiosInspector(mostrarAviso)`: valida y guarda los cambios del inspector.
- `pintarChat()`: renderiza mensajes, pasos, temporizadores y tarjetas de acción.
- `horaAhora()`: devuelve la hora local en formato `HH:MM`.
- `msgChat(m)`: añade un mensaje al chat y lo vuelve a dibujar.
- `cerrarNotificacionAccion()`: cierra y limpia la notificación simulada del móvil.
- `mostrarNotificacionAccion(texto, tipo, duracion)`: muestra un toast de recordatorio, evento o tarea.
- `emailValido(email)`: valida el formato de una dirección de correo.
- `confirmarCorreoReal(email)`: abre el modal de consentimiento y espera la decisión.
- `cerrarConfirmacionCorreo(resultado)`: cierra el modal y resuelve la confirmación pendiente.
- `conectarModalCorreoReal()`: registra validación, consentimiento y envío del resumen.
- `ejecutarAccion(nodo, mensaje, contexto)`: ejecuta las acciones simuladas o autorizadas del nodo.
- `evaluarCondicion(nodo, mensaje, contexto, fuenteChat)`: evalúa una condición con IA o emulación.
- `llamarNodo(nodo, mensaje, contexto, fuenteChat)`: ejecuta acciones localmente y delega nodos compatibles a IA/emulación.
- `esperar(ms)`: crea una espera asíncrona de la duración indicada.
- `ejecutarFlujo(grafo, mensaje, disparadorId)`: recorre las conexiones y ejecuta cada bloque del agente.
- `salir()`: detiene timers, revoca recursos temporales y vuelve a la pantalla de acceso.
- `init()`: carga datos, conecta controles e inicia las consultas periódicas.

### Funciones de `connAI.js`

- `obtenerConfig()`: combina valores predeterminados con la configuración guardada localmente.
- `guardarConfig(cfgObj)`: guarda cambios de configuración en el navegador.
- `usarPorDefecto()`: restaura y guarda los valores predeterminados.
- `estaActiva()`: comprueba si la IA está configurada y fuera del cooldown.
- `obtenerEstadoFallback()`: devuelve estado y tiempo restante del fallback.
- `activarFallback(motivo, duracionMs, response, porLimite)`: activa fallback temporal y gestiona límites de cuota.
- `esErrorDeLimite(status, data)`: identifica errores de cuota o límite de peticiones.
- `limiteConfig(config, clave, predeterminado)`: obtiene un límite numérico seguro de la configuración.
- `recortarMensaje(valor, limite)`: recorta un texto a la longitud configurada.
- `omitirVacios(valor)`: elimina valores vacíos de objetos y arrays antes de serializarlos.
- `prepararContenido(ctx, config)`: selecciona y limita el contexto enviado al proveedor.
- `construirContexto(ctx, config)`: compone las instrucciones de sistema y el JSON de entrada.
- `construirContextoPorEtapa(ctx)`: expone la construcción del contexto para la etapa solicitada.
- `claveCache(payload, contenido)`: genera la clave de caché de una petición.
- `obtenerCache(clave, ttl)`: recupera una respuesta válida dentro de su TTL.
- `guardarCache(clave, resultado, ttl)`: almacena una respuesta válida con límite de entradas.
- `extraerTexto(data, proveedor)`: extrae el texto de la respuesta del proveedor.
- `interpretarRespuesta(raw, op)`: interpreta y valida el JSON devuelto por el modelo.
- `ejecutarConIA(payload)`: envía una petición a la API, aplica caché y devuelve el resultado o activa fallback.

La API pública `TallerConnAI` expone siete métodos: `obtenerConfig`,
`guardarConfig`, `usarPorDefecto`, `estaActiva`, `obtenerEstadoFallback`,
`construirContextoPorEtapa` y `ejecutarConIA`.

### Funciones de `emulacion.js`

- `normalizar(str)`: normaliza texto para compararlo sin diferencias de acentos o formato.
- `tokenizar(str)`: divide el texto en palabras significativas.
- `recortar(s, n)`: limita la longitud de una cadena.
- `configurar(nuevasOpts)`: actualiza las opciones del motor y sus integraciones.
- `cargarChat(forzar)`: carga y prepara el corpus de `chat.json`.
- `detectarTemaTexto(texto)`: identifica el tema más probable de un mensaje.
- `buscarMensajes(consulta, filtros)`: busca mensajes relevantes por texto, tema o rol.
- `resumenPorTemas()`: cuenta los mensajes disponibles por categoría.
- `detectarIntencionPrompt(prompt)`: clasifica la intención descrita en las instrucciones del nodo.
- `detectarTemaEnPrompt(prompt)`: detecta si las instrucciones mencionan un tema del catálogo.
- `intentarProveedorExterno(op, payload)`: prueba el proveedor programático o webhook configurado.
- `ejecutarNodo(params)`: genera una respuesta simulada o usa una respuesta externa válida.
- `evaluarCondicion(params)`: evalúa una condición sobre el mensaje y el contexto.

`TallerEmulacion.totalMensajes()` devuelve el número de mensajes cargados en memoria.

### Funciones de `profesor.js`

- `$(id)`: obtiene un elemento del documento por identificador.
- `esc(s)`: escapa texto antes de insertarlo en HTML.
- `mostrarToast(msg)`: muestra un aviso temporal al formador.
- `esEtapa4()`: indica si está activa la etapa de protección.
- `cambiarEtapaA(nuevoIdx)`: cambia la etapa y sincroniza el estado de sesión.
- `cargarConfigYBanco()`: carga configuración y contenido de etapas y ataques.
- `postScript(payload)`: envía una petición al backend con timeout.
- `enviarAccionProfesor(accion, extra)`: envía una acción docente y aplica la respuesta.
- `aplicarEstadoProfesor(d)`: actualiza el estado local con sesión y datos de alumnos.
- `consultarProfesor()`: solicita y actualiza los datos actuales del panel.
- `formatearTiempo(ms)`: convierte milisegundos a `MM:SS`.
- `retosDeEtapa(etapa)`: obtiene los retos principal y secundarios de una etapa.
- `progresoRetosAlumno(alumno, retosEtapa)`: calcula el progreso de un alumno en la etapa.
- `htmlChipsAlumnos()`: genera los indicadores de progreso individual.
- `htmlAtaquesDocente()`: genera controles y detalles de los ataques disponibles.
- `htmlPanelEtapa()`: renderiza guion, acciones del formador y progreso de la etapa.
- `actualizarRelojEtapa()`: refresca el reloj y la barra de progreso.
- `alternarCorregidasDocente()`: muestra u oculta las respuestas corregidas de la misión.
- `render()`: actualiza etapas, panel docente, métricas, podio y tabla de alumnos.
- `abrirModalAlumno(id)`: muestra el detalle del flujo de un alumno.
- `exportarCSV()`: descarga un CSV con datos de progreso y estrellas.
- `lanzarAtaquePorId(id)`: activa un ataque para el alumnado en la etapa de protección.
- `desbloquearDespertadorDocente()`: habilita el Despertador para la sesión.
- `guardarAjustesSesion(event)`: persiste y valida permisos de correo y diploma.
- `cargarEjemploDocente(ejemploId)`: solicita añadir un diagrama de ejemplo al alumnado.
- `init()`: carga datos, registra eventos y activa consultas y reloj periódicos.

### Funciones de `Code.gs`

- `doGet(e)`: responde a solicitudes GET con estado y versión del backend.
- `doPost(e)`: procesa acciones de sesión, sincronización, métricas, IA y correo.
- `obtenerHoja(nombre, cabeceras)`: obtiene o crea una hoja de cálculo con cabeceras.
- `asegurarSesion(codigo, crearSiNoExiste)`: recupera una sesión o inicializa sus valores predeterminados.
- `guardarSesion(codigo, sesObj)`: inserta o actualiza el registro de sesión.
- `guardarAlumno(codigo, reg)`: inserta o actualiza los datos y el progreso de un alumno.
- `obtenerAlumno(codigo, nombre)`: busca un alumno dentro de una sesión.
- `listarAlumnos(codigo)`: devuelve los alumnos registrados para el código de sesión.
- `calcularPodio(codigo)`: devuelve los tres alumnos con más estrellas.
- `obtenerMejorAlumno(codigo, destacadoId)`: resuelve el alumno destacado o el primero del ranking.
- `calcularProgresoClase(codigo)`: suma retos posibles y completados de la clase.
- `emailResumenValido(email)`: valida la dirección antes de aceptar un envío.
- `contarRetosSuperadosResumen(extra)`: cuenta retos completados para el resumen.
- `contarAtaquesBloqueadosResumen(extra)`: cuenta ataques bloqueados para el resumen.
- `enviarResumenCorreo(codigo, data)`: comprueba permisos y límite de envío y remite una plantilla fija.
- `resolverNodoIA(nodo, msg, ctx)`: genera una respuesta de backend opcional o una respuesta local sencilla.
- `resolverCondicionIA(nodo, msg, ctx)`: evalúa localmente condiciones de deberes o urgencia.
- `jsonOut(obj)`: serializa una respuesta JSON para Apps Script.
