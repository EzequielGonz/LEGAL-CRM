import { marcaDeEntorno, type EnvEntorno } from "@/lib/entorno/entorno";

/**
 * Franja que avisa que esto no es el panel real (25/12, NAV-1). Solo sale en la preview o en un ensayo.
 *
 * Ocupa su propio renglón arriba de todo: no flota, así que no tapa botones ni la barra de abajo del celular. Las
 * pantallas que miden justo el alto de la ventana se achican lo que mide la franja, para que nada quede cortado.
 * Va una capa por encima del ingreso, que cubre toda la ventana con su escena (el escenario y los destinos), y por
 * debajo de cualquier hoja o ventana del panel. Colores propios y fijos porque va fuera del panel, donde los tokens
 * `--e-*` no llegan (contraste mayor a 7:1).
 */
export const ALTO_FRANJA = 24;
/** Más que los destinos del ingreso (1) y menos que todo lo que se abre encima en el panel (desde 15). */
export const CAPA_FRANJA = 2;

export const COLORES_FRANJA = { apagado: { fondo: [250, 214, 137], texto: [48, 30, 4] }, permitido: { fondo: [122, 22, 22], texto: [255, 255, 255] } } as const;

const rgb = (c: readonly number[]) => `rgb(${c.join(" ")})`;

const AJUSTE_DE_ALTO = `
@media (min-width: 1024px) {
  .marco-panel.marco-panel { min-height: calc(100vh - ${ALTO_FRANJA}px); }
  .marco-panel > main#contenido, .marco-panel .menu-estudio { height: calc(100vh - ${ALTO_FRANJA}px); }
  .marco-panel main .marco-inbox { height: calc(100vh - 4rem - ${ALTO_FRANJA}px); }
  .marco-panel main .marco-inbox.\\!mt-0 { height: calc(100vh - 17rem - ${ALTO_FRANJA}px); }
}
@media (max-width: 767px) {
  .marco-panel main .marco-inbox:has(.cc-marco-chat) { height: calc(100dvh - 4.5rem - ${ALTO_FRANJA}px) !important; }
}
.sv.sv { top: ${ALTO_FRANJA}px; }
.cl-pagina.cl-pagina { min-height: calc(100dvh - ${ALTO_FRANJA}px); }
.cl-pagina .cl, .cl-pagina .cl-centro { height: calc(100dvh - ${ALTO_FRANJA}px); }
@media (min-width: 900px) { .cl-pagina .cl-lado { height: calc(100dvh - ${ALTO_FRANJA}px); } }
`;

export function MarcaEntorno({ env }: { env?: EnvEntorno }) {
  const marca = marcaDeEntorno(env);
  if (!marca) return null;
  const c = marca.salidasReales ? COLORES_FRANJA.permitido : COLORES_FRANJA.apagado;
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: AJUSTE_DE_ALTO }} />
      <div
        role="note"
        aria-label="Entorno de prueba"
        data-entorno={marca.entorno}
        className="flex items-center justify-center px-3 text-center text-xs font-semibold"
        style={{ position: "relative", zIndex: CAPA_FRANJA, height: ALTO_FRANJA, backgroundColor: rgb(c.fondo), color: rgb(c.texto) }}
      >
        {marca.texto}
      </div>
    </>
  );
}
