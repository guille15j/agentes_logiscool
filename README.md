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
  del progreso de los alumnos.
- `retos.json`: etapas, encuestas, retos, reglas, ataques y guion docente.

La sesión se organiza en cinco etapas: misión, construcción del agente, toma de
decisiones, defensa ante ataques y cierre. El flujo del alumno admite nodos de
entrada, agente, condición, acción y salida.

## Arquitectura

- Frontend estático en HTML, CSS y JavaScript, sin proceso de compilación.
- `emulacion.js` ofrece respuestas y evaluación local a partir del chat de
  ejemplo de `chat.json`.
- `connAI.js` permite, de forma opcional, conectar los nodos y evaluar
  condiciones con Gemini u otro proveedor compatible configurando su endpoint.
  Si la API falla o alcanza su cuota, la aplicación recurre a la emulación.
- `Code.gs` implementa el backend de Google Apps Script para sincronizar la
  sesión del formador y el progreso de los alumnos. `config.json` proporciona
  la URL del servicio, el código de sesión inicial y el intervalo de consulta.
- `config.js` define los valores predeterminados de la conexión de IA y carga
  `config.json`.

Las acciones del flujo preparan avisos simulados; no envían mensajes reales.
La integración de webhooks y la evaluación efectiva de los ataques mediante la
respuesta del modelo siguen pendientes.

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
