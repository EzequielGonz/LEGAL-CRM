import type { AgenteTorre, PisoTorreId } from "./torre";

type Especialidad = [id: string, nombre: string, responsabilidad: string];

// La cochera es un paso a la planta de apoyo. Los puestos previstos sólo se muestran en el plano y en la escena.
const ESPECIALIDADES: Record<Exclude<PisoTorreId, "cochera">, Especialidad[]> = {
  lobby: [
    ["prioridades", "Coordinación de urgencias", "Ordenar las incidencias por impacto y ubicar al responsable de guardia."],
    ["relevo", "Relevo de turnos", "Reunir los pendientes del turno y verificar quién sigue cada caso."],
  ],
  captacion: [
    ["canal", "Control de canal de origen", "Distinguir el canal de entrada antes de asignar una consulta a una mesa."],
    ["reingresos", "Revisión de reingresos", "Detectar consultas repetidas y comprobar que cada una conserve su historial."],
  ],
  "diseno-preferencias": [
    ["materiales", "Materiales e iluminación", "Revisar reflejos, escala y lectura de cada superficie de la Oficina."],
    ["movimiento", "Cámara y movimiento", "Probar recorridos, transiciones y el modo de movimiento reducido."],
    ["tipografia", "Tipografía de interfaces", "Controlar jerarquía, contraste y cortes en pantallas angostas."],
    ["dispositivos", "Calidad visual móvil", "Comparar composición y tamaño táctil entre celular y escritorio."],
  ],
  cerebro: [
    ["vigencia", "Vigencia de memoria", "Identificar instrucciones reemplazadas y conservar el origen de cada decisión."],
    ["relevos", "Continuidad entre modelos", "Comprobar que un relevo reciba el último avance verificado y sus límites."],
    ["costos", "Presupuesto por tarea", "Distinguir cupo incluido de gasto adicional antes de asignar trabajo."],
  ],
  redes: [
    ["comentarios", "Moderación de comentarios", "Separar preguntas, reclamos y pedidos de contacto para revisión."],
    ["vertical", "Revisión de video vertical", "Comprobar subtítulos, zonas seguras y encuadre antes de aprobar una pieza."],
  ],
  panel: [
    ["recepcion", "Trazabilidad de recepción", "Seguir un evento desde su entrada hasta la bandeja y verificar duplicados."],
    ["rendimiento", "Rendimiento del navegador", "Separar la espera de datos del tiempo de renderizado y de carga de modelos."],
    ["retorno", "Pruebas de retorno", "Verificar que al volver a una pantalla se conserven filtros, foco y borradores."],
  ],
  "landing-seo": [
    ["formularios", "Pruebas de formularios", "Validar campos, atribución y destino de cada consulta de prueba."],
    ["velocidad", "Carga de páginas", "Localizar imágenes pesadas y saltos de contenido en conexiones lentas."],
  ],
  direccion: [
    ["aprobaciones", "Control de aprobaciones", "Distinguir una propuesta de una acción aprobada y revisar su alcance."],
    ["recuperacion", "Continuidad operativa", "Verificar los puntos de retorno y las pruebas de recuperación."],
  ],
  apoyo: [
    ["adjuntos", "Clasificación de adjuntos", "Ordenar archivos de trabajo por origen, versión y propósito."],
    ["evidencia", "Verificación de entregas", "Comprobar que cada entrega tenga evidencia de pruebas y responsable de revisión."],
  ],
};

/** No se registra ningún ejecutor. El catálogo carece de credenciales, cola y permisos. */
export function puestosPrevistos(): AgenteTorre[] {
  return Object.entries(ESPECIALIDADES).flatMap(([piso, roles]) =>
    roles.map(([id, nombre, rol]): AgenteTorre => ({
      id: `previsto:${piso}:${id}`,
      nombre,
      rol,
      piso: piso as PisoTorreId,
      sede: piso === "apoyo" ? "oficina" : "edificio",
      previsto: true,
      estado: "en_pausa",
      tarea: null,
      area: null,
      jefe: false,
      director: false,
      equipo: 1,
      rubro: null,
    })),
  );
}
