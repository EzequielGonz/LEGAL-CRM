/**
 * Herramientas del núcleo común para el agente Claude (orden 22, 11/12). Pura: solo las
 * declaraciones (las suma `lib/claude/agente/definicion.ts`); la ejecución está en
 * `herramientas-servidor.ts` de esta carpeta.
 *
 * - leer_cerebro: el contexto común (órdenes, dueño, frentes, lo aprendido, lo que hizo cada
 *   uno, cifras y mapa), para un rubro o los cuatro. Es lo mismo que leen las demás piezas.
 *   Con «pregunta» busca en la memoria del Cerebro (12/12: reemplaza para el agente a
 *   memoria_del_cerebro y consultar_cerebro, que hacían lo mismo).
 * - anotar_en_cerebro: deja en la bitácora común qué hizo, qué aprendió y qué quedó, para que
 *   Jarvis, el chat, la Oficina y la empresa lo sepan.
 */

const PERFIL = { type: "string", enum: ["juridico", "coberturas_medicas", "agencia_0km", "marketing"], description: "Perfil (rubro) si es de uno solo. Sin perfil: los cuatro." };

export const HERRAMIENTAS_DEL_CEREBRO = [
  {
    name: "leer_cerebro",
    description:
      "El Cerebro del negocio, en una sola herramienta. Sin pregunta: lee el núcleo común, lo mismo que ven Jarvis, el chat, la Oficina y la empresa (órdenes vivas del dueño, lo esencial del dueño, cada frente, lo aprendido, lo que hizo cada pieza en la bitácora, las cifras de la semana por rubro y dónde está el mapa del código). Con pregunta: busca en la memoria del Cerebro (órdenes, reglas, estado verificado, pendientes y plan, bitácora, estilo del dueño, propuestas, mapa del código y lo que el dueño le enseñó) y devuelve las secciones que coinciden. Con perfil, solo ese rubro y lo general. Usala antes de responder sobre reglas, decisiones, qué se hizo o qué falta. Solo lectura.",
    parametersJsonSchema: { type: "object", properties: { pregunta: { type: "string", description: "Qué buscar en la memoria, en palabras simples (opcional: sin pregunta, el núcleo completo)." }, perfil: PERFIL } },
  },
  {
    name: "anotar_en_cerebro",
    description:
      "Anota en la bitácora común del Cerebro lo relevante que hiciste (un cambio, una decisión, una tarea terminada), qué aprendiste y qué quedó pendiente, para que las demás piezas lo sepan. Una anotación por cosa importante, no por cada paso. Sin datos de personas ni claves.",
    parametersJsonSchema: {
      type: "object",
      properties: {
        que_hizo: { type: "string", description: "Qué hiciste, en una o dos líneas (hasta 600 caracteres)." },
        que_aprendio: { type: "string", description: "Qué aprendiste o qué conviene recordar (opcional)." },
        pendiente: { type: "string", description: "Qué quedó pendiente y de quién (opcional)." },
        referencia: { type: "string", description: "Rama, PR, archivo o pantalla de referencia (opcional)." },
        perfil: PERFIL,
      },
      required: ["que_hizo"],
    },
  },
] as const;

export const NOMBRES_HERRAMIENTAS_DEL_CEREBRO: readonly string[] = HERRAMIENTAS_DEL_CEREBRO.map((h) => h.name);
