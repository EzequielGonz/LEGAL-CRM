import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

/**
 * Etapa 0B (AIS-3): cada ruta que escribe está clasificada. La preview comparte la base con producción, así que lo que
 * se guarda ahí lo puede usar el bot, la cola o la tarea programada de verdad.
 *
 *  - FRENA: tiene que llamar a la guardia de `src/lib/entorno/diferidos.ts`. Lo que solo pausa o apaga queda libre
 *    (qué frena cada una: etapa0-entorno-guardias.test.ts).
 *  - YA_FRENA: la guardia o el candado están en la función que llama; la ruta no necesita nada.
 *  - LIBRE: no hace salir nada, o lo que hace es frenar. Con el motivo.
 *
 * Una ruta nueva sin clasificar hace fallar esta prueba: hay que decidir en qué grupo va.
 */

/** Mientras sea false, las rutas de FRENA sin guardia se listan como «todo». Pasalo a true apenas estén todas puestas. */
const TODO_CABLEADO = true;

const FRENA: Record<string, string> = {
  // Campañas y seguimientos
  "campaigns/tick": "corre las colas reales: consumiría envíos que acá no salen",
  "campaigns/[id]/launch": "la manda el latido",
  "campaigns/[id]": "PATCH: una campaña en curso usa el cambio",
  "campaigns/[id]/agregar-base": "suma destinatarios",
  "campaigns/[id]/reintentar-limitados": "vuelve a encolar",
  "campaigns/[id]/destinatarios/[ccId]": "solo reintentar",
  "campaigns/import": "suma destinatarios",
  "marketing/auto-outreach": "solo activar",
  "marketing/ejecutar-base": "arma y pone a correr envíos",
  "marketing/extraer": "la sigue el latido y gasta; cancelar queda libre",
  "marketing/scraping": "gasta y puede lanzar",
  "marketing/scraping/queue": "POST: la corre el latido",
  "marketing/presupuestos": "enviar y programar",
  "seguimiento/config": "activar o cambiar las horas; apagar queda libre",
  "seguimiento/tareas/[id]": "solo reintentar",
  "cerebro/arreglar": "vuelve a reservar seguimientos fallidos",
  recontacto: "solo encender",
  landing: "producción les escribe a los formularios",
  limpieza: "enciende el motor de caídos y mueve estados; solo simular queda libre",
  // A quién se le puede escribir y cuándo
  "revision/detenciones/[id]/levantar": "producción puede volver a escribirle",
  "revision/ahora-no": "POST: levanta detenciones y prende el bot",
  "captados/revision": "una persona vuelve a quedar en circuito",
  "contacts/[id]": "solo si cambia el teléfono",
  calendario: "POST: días y horarios en que se escribe",
  "calendario/[id]": "archivar una excepción abre un día",
  // Chats y mensajes entrantes
  "agent/process": "corre un turno sobre un chat real y la respuesta no sale",
  "conversations/[id]/toggle-ai": "solo prender",
  "oportunidades/[id]": "solo captar y devolver al bot",
  "revision/retenidos/[id]": "solo reprocesar",
  "admin/reprocesar-retenidos": "los marca revisados y la respuesta no sale",
  "webhooks/whatsapp": "POST: se guardaría un mensaje real sin que nadie conteste",
  "webhooks/meta": "POST: igual que WhatsApp",
  "webhooks/wasender": "igual que WhatsApp",
  // Interruptores, líneas y avisos
  "acceso/pausa": "solo reanudar",
  "acceso/tareas-servidor": "solo encender tareas programadas",
  "perfiles/atencion-24h": "solo habilitar",
  "perfiles/[id]": "el nombre con el que se presenta el bot",
  "perfiles/[id]/lineas": "línea nueva disponible",
  "perfiles/[id]/lineas/[lineId]": "bot, campañas y límite de la línea; apagar queda libre",
  "audios/ajuste": "solo encender",
  "notification-phones": "POST: a quién le llegan los avisos",
  "notification-phones/[id]": "deja a alguien sin avisos en producción: se frena a propósito",
  "profile/phone": "teléfono principal de avisos",
  "push/suscripcion": "producción le manda avisos a ese equipo",
  "push/suscripcion/[id]": "solo activar",
  // Citas
  "contacts/[id]/appointments": "genera recordatorios",
  "appointments/[id]/mover": "reprograma avisos",
  "appointments/[id]/llamada": "reprograma avisos",
  // Publicaciones y plantillas
  "contenido/pieza": "solo programar",
  "contenido/piezas": "POST: piezas con fecha",
  "contenido/politica": "publicación automática; pausar queda libre",
  "redes/conexion": "PUT: publicación automática y marca; apagar queda libre",
  "redes/piezas/[id]": "quedaría cancelada acá y saldría igual",
  "plantillas/enviar-a-meta": "guardaría resultados falsos",
  "plantillas/archivo": "guardaría resultados falsos",
  "plantillas/asignaciones": "qué plantilla sale",
  "plantillas/asignaciones/[id]": "deja campañas sin plantilla",
  "plantillas/por-uso": "qué plantilla sale",
  "plantillas/sincronizar": "asigna plantillas sola",
  "wasender/plantillas": "POST: texto que usan los envíos",
  "wasender/plantillas/[id]": "texto que usan los envíos",
  // El bot de producción (es solo un freno: no toca versiones ni configuración)
  "agentes/publicar": "versión que usa el bot",
  "agentes/evaluacion-real": "gasta IA y el resultado habilita publicar",
  "agentes/asignaciones": "POST: solo activar",
  "agentes/entrenamiento": "solo aprobar y correr",
  "agentes/entrenamiento/latido": "gasta y deja propuestas",
  "agentes/informes/[id]/aplicar": "suma al bot",
  "agentes/conocimiento": "suma al bot",
  "agentes/ficha": "POST: datos que usa el bot",
  "agentes/roles": "POST: rol que usa el bot",
  "agents/[area]": "agente que usa el bot",
  "perfiles/conocimiento": "POST: versión que rige",
  "perfiles/laboratorio": "POST: aplicar, volver atrás, prueba A/B e instrucciones",
  "asistente/acciones/[id]": "POST: ejecuta la propuesta",
  "asistente/acciones/[id]/deshacer": "reescribe el texto del bot",
  // Oficina y agentes
  oficina: "POST: la empresa de agentes toma la tarea",
  "oficina/[id]": "PATCH: pedir cambios la devuelve a la cola; POST: Gemini toma la tarea",
  "oficina/arrancar": "dispara trabajo real",
  "oficina/empresa": "PATCH: interruptor y topes",
  "oficina/gemini-tanda": "toma tareas reales y gasta",
  "bandeja-claude/[id]": "solo aprobar",
  "cerebro/pendientes": "PATCH: solo delegar",
  "claude/agente/preparar": "cambia el agente real",
  "claude/agente/sesiones": "POST: trabaja con conectores reales",
  "claude/agente/sesiones/[id]/mensaje": "trabaja con conectores reales",
  "claude/agente/sesiones/[id]/confirmar": "trabaja con conectores reales",
  // El canal en vivo (GET, …/eventos) no escribe por método: lo cubre etapa0-entorno-guardias.test.ts.
  "agenda/availability": "son los turnos que el bot ofrece a las personas",
};

const YA_FRENA: Record<string, string> = {
  "oficina/empresa/latido": "latidoDelCerebro",
  "oficina/empresa/interruptores": "PATCH: motivoDiferidoFrenado antes de guardar los permisos",
  "conversations/[id]/messages": "sendOutboundMessage",
  "conversations/[id]/plantilla": "whatsapp/client (falta frenar antes de tomar el chat: reapertura-servidor)",
  "lineas/numero": "ejecutarPasoNumero",
  "wasender/lineas": "crearLinea",
  "wasender/lineas/[id]": "editarLinea; archivar es apagar",
  "wasender/lineas/[id]/conectar": "conectar, desconectar y recibirAqui",
  "redes/facebook": "facebook-pagina",
  "redes/whatsapp": "whatsapp-perfil",
  "push/prueba": "sendToDevices",
  "claude-code/mensaje": "github/repo",
  "claude-code/sesiones/[id]/publicar": "github/repo",
};

const SOLO_DATOS = "guarda o lee datos del panel; no hace salir nada";
const PRUEBA_DEL_BOT = "prueba con mensajes ficticios; no cambia el bot que contesta";
const PROPONE = "propone; lo que hace algo se confirma en otra ruta";
const FRENO = "solo detiene o cierra";

const LIBRE: Record<string, string> = {
  "acceso/cerrar-otras": "sesiones del panel",
  "acceso/ingresar": "sesiones del panel",
  "acceso/pin": "acceso al panel",
  "acceso/salir": "sesiones del panel",
  "campaigns": "crea en borrador",
  "campaigns/plan": "vista previa",
  "campaigns/[id]/archivo": "archivar pausa y recuperar no reanuda",
  "campaigns/[id]/pause": FRENO,
  "appointments/[id]": "no envía ni reprograma avisos",
  "appointments/[id]/cancel": FRENO,
  "hoy/descartar": FRENO,
  "revision/detenciones": FRENO,
  "claude/agente/sesiones/[id]/interrumpir": FRENO,
  "seguimiento/repesca": "arma una base; no envía",
  "adjuntos/[id]/guardar": SOLO_DATOS,
  "audios/[messageId]/texto": SOLO_DATOS,
  "bandeja-claude": SOLO_DATOS,
  bases: SOLO_DATOS,
  "bases/[id]": SOLO_DATOS,
  "bases/[id]/archivo": SOLO_DATOS,
  "bases/upload-url": SOLO_DATOS,
  "cerebro/central": SOLO_DATOS,
  "cerebro/conocimiento": SOLO_DATOS,
  "cerebro/informe-semanal": SOLO_DATOS,
  "cerebro/preguntar": SOLO_DATOS,
  "claude-code/sesiones/[id]": SOLO_DATOS,
  "claude/accion": SOLO_DATOS,
  "claude/agente/sesiones/[id]": SOLO_DATOS,
  "claude/chats": SOLO_DATOS,
  "claude/chats/[id]": SOLO_DATOS,
  "jarvis/anotacion": SOLO_DATOS,
  "jarvis/charlas/[id]": SOLO_DATOS,
  "jarvis/detener": "corta una respuesta en curso; no envía ni cambia el panel",
  "jarvis/chat/[id]": "lee el chat y sugiere; no guarda ni envía",
  contenido: SOLO_DATOS,
  "contenido/auditoria": SOLO_DATOS,
  "contenido/brief": SOLO_DATOS,
  "conversations/[id]/subida": SOLO_DATOS,
  decisiones: SOLO_DATOS,
  "oficina/[id]/video": "pide un guion a Gemini y anota el gasto, como el asistente; no cambia la tarea",
  "oficina/empresa/deshacer": SOLO_DATOS,
  "perfiles/activo": SOLO_DATOS,
  "perfiles/marca": SOLO_DATOS,
  recordatorios: SOLO_DATOS,
  "recordatorios/[id]": SOLO_DATOS,
  "redes/accesos": SOLO_DATOS,
  "redes/instagram-enlace": SOLO_DATOS,
  "redes/publicidad": SOLO_DATOS,
  "revision/incidencias/[id]": SOLO_DATOS,
  studios: SOLO_DATOS,
  "agentes/ajuste": PRUEBA_DEL_BOT,
  "agentes/biblioteca": PRUEBA_DEL_BOT,
  "agentes/comparar": PRUEBA_DEL_BOT,
  "agentes/corpus": PRUEBA_DEL_BOT,
  "agentes/crear": PRUEBA_DEL_BOT,
  "agentes/evaluacion": PRUEBA_DEL_BOT,
  "agentes/informes": PRUEBA_DEL_BOT,
  "agentes/pedidos": PRUEBA_DEL_BOT,
  "agentes/probar-real": PRUEBA_DEL_BOT,
  "agentes/simulador": PRUEBA_DEL_BOT,
  "laboratorio/simular": PRUEBA_DEL_BOT,
  asistente: PROPONE,
  "asistente/acciones/[id]/plan": PROPONE,
  "asistente/charlas": PROPONE,
  "asistente/charlas/[id]": PROPONE,
  "asistente/general": PROPONE,
  "asistente/general/archivos": PROPONE,
  "claude/chat": PROPONE,
  "jarvis/mensaje": PROPONE,
};

const API = "src/app/api";
const ESCRIBE = /export\s+(?:async\s+)?(?:function|const)\s+(?:POST|PUT|PATCH|DELETE)\b|export\s*\{[^}]*\b(?:POST|PUT|PATCH|DELETE)\b/;
const GUARDIA = /\b(?:respuestaDiferidoFrenado|motivoDiferidoFrenado|frenarSalida)\(/;

const codigo = new Map(
  readdirSync(API, { recursive: true, encoding: "utf8" })
    .filter((f) => /(^|[\\/])route\.tsx?$/.test(f))
    .map((f): [string, string] => [relative(API, join(API, f, "..")).replaceAll("\\", "/"), readFileSync(join(API, f), "utf8")])
    .filter(([, texto]) => ESCRIBE.test(texto))
);

test("cada ruta que escribe está clasificada una sola vez", () => {
  const clasificadas = [FRENA, YA_FRENA, LIBRE].flatMap((g) => Object.keys(g));
  assert.equal(new Set(clasificadas).size, clasificadas.length, "hay una ruta en dos grupos");
  assert.deepEqual([...codigo.keys()].filter((r) => !clasificadas.includes(r)).sort(), [], "rutas nuevas sin clasificar: decidí si frenan en la preview");
  assert.deepEqual(clasificadas.filter((r) => !codigo.has(r)).sort(), [], "rutas clasificadas que ya no existen");
});

const sinGuardia = Object.keys(FRENA).filter((r) => !GUARDIA.test(codigo.get(r) ?? ""));

test("las rutas con efecto en producción frenan en la preview", { todo: TODO_CABLEADO ? false : `faltan ${sinGuardia.length} rutas` }, () => {
  assert.deepEqual(sinGuardia, [], "falta la guardia de src/lib/entorno/diferidos.ts");
});
