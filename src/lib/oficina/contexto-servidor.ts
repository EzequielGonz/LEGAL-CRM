import { buscarEnCerebro, type SeccionCerebro } from "@/lib/jarvis/cerebro-memoria";
import { seccionesDelCerebro } from "@/lib/jarvis/cerebro-memoria-servidor";
import { armarContexto } from "@/lib/oficina/contexto";
import { contextoDelCerebro } from "@/lib/cerebro/nucleo/contexto-servidor";

/**
 * Contexto real para Gemini en la Oficina (27/11, pedido del dueño: «el cerebro
 * conectáselo a Gemini y el mapa también, así tiene todo el contexto»).
 *
 * Gemini no ve el código ni las pantallas; sin esto inventaba botones, estados y
 * hasta reglas. Se le pasan las partes del cerebro y de los mapas (los informes
 * de Graphify viven en `cerebro/mapa-*`) que tocan el pedido, más las órdenes
 * vigentes. 11/12 (orden 22): arranca con el núcleo común del Cerebro
 * (`contextoDelCerebro`, filtrado por el rubro de la tarea) y después suma las
 * secciones de los `.md` que tocan el pedido.
 */
export async function contextoParaGemini(titulo: string, pedido: string, quien: { para?: "oficina" | "empresa"; rubro?: unknown } = {}): Promise<string> {
  // Orden 22 (11/12): primero el núcleo común del Cerebro (órdenes, dueño, frentes, lo aprendido,
  // lo que hizo cada pieza, cifras y mapa), igual que el resto de las piezas; después lo de la tarea.
  const nucleo = await contextoDelCerebro({ para: quien.para ?? "oficina", consulta: [titulo, pedido].join(" "), perfil: quien.rubro });
  let secciones: SeccionCerebro[] = [];
  try {
    secciones = seccionesDelCerebro();
  } catch {
    return nucleo;
  }
  const consulta = `${titulo} ${pedido}`;
  const esMapa = (s: SeccionCerebro) => s.archivo.startsWith("mapa-");
  const esOrden = (s: SeccionCerebro) => s.archivo.startsWith("02-ordenes-vigentes");
  // El negocio y cómo funciona el panel: van siempre primero.
  const esBase = (s: SeccionCerebro) => /^(01-negocio-y-marcas|03-crm-y-bots)/.test(s.archivo);
  // Afuera: charlas viejas (pueden nombrar personas), traspasos, bitácora y notas sobre el propio Claude.
  const esRuido = (s: SeccionCerebro) => /^(chats\/|traspaso-|bitacora|README|19-|20-|biblioteca\/prompt)/.test(s.archivo);
  const propio = armarContexto({
    // Las órdenes ya vienen en el núcleo: acá no se repiten.
    ordenes: [],
    cerebro: [
      ...buscarEnCerebro(secciones.filter(esBase), consulta, 3, 1400),
      ...buscarEnCerebro(secciones.filter((s) => !esMapa(s) && !esOrden(s) && !esBase(s) && !esRuido(s)), consulta, 3, 1200),
    ],
    mapa: buscarEnCerebro(secciones.filter(esMapa), consulta, 2, 1000),
  });
  return [nucleo, propio ? `### Lo del cerebro que toca esta tarea\n${propio}` : ""].filter(Boolean).join("\n\n");
}
