/**
 * 26/12 · Tocar un filtro y que la pantalla no cambie (Contactos, Prospectos, Campañas, Agenda).
 *
 * El servidor contestaba bien, pero el React que trae Next 15.5 pierde el aviso de «ya llegó» si le entra justo mientras
 * está dibujando: la pantalla nueva queda esperando para siempre. React lo corrigió en facebook/react#36134; Next 15.5.31
 * todavía trae el anterior. Esto aplica ese mismo cambio al compilar, sin tocar node_modules.
 *
 * Si el texto no está, corta la compilación: o Next ya trae el arreglo (y esto se saca, con su regla en next.config.mjs) o
 * cambió y hay que volver a mirarlo. Así nunca se publica sin saberlo.
 */
const ANTES = "? 0 === (executionContext & 2) && prepareFreshStack(root, 0)";
const DESPUES = "? (0 === (executionContext & 2) ? prepareFreshStack(root, 0) : (workInProgressRootPingedLanes |= pingedLanes))";

function corregirAvisoPerdido(codigo) {
  const partes = codigo.split(ANTES);
  if (partes.length !== 2) {
    throw new Error(`scripts/react-aviso-perdido.cjs: se esperaba un solo lugar para corregir en el React de Next y hay ${partes.length - 1}. Mirá si la versión nueva ya trae facebook/react#36134.`);
  }
  return partes.join(DESPUES);
}

/** Forma de «loader» de webpack: recibe el archivo y devuelve el corregido. */
module.exports = function (codigo) {
  return corregirAvisoPerdido(codigo);
};
module.exports.corregirAvisoPerdido = corregirAvisoPerdido;
module.exports.ARCHIVO = /[\\/]next[\\/]dist[\\/]compiled[\\/]react-dom[\\/]cjs[\\/]react-dom-client\.production\.js$/;
