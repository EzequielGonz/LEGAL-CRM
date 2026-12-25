/**
 * Lo que la persona suma a un presupuesto que ya pidió (25/12). Puro.
 *
 * Con el pedido sin preparar se agrega al detalle; con el archivo ya cargado va a las notas, para que el equipo lo vea
 * sin tocar lo que ya armó. Devuelve null si no trae nada nuevo.
 */
const LARGO = 2000;
const llano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[^a-z0-9ñ]+/g, " ").trim();

/** Agrega al final y, si no entra, recorta lo viejo: lo último que pidió nunca se pierde. */
function agregar(previo: string | null, nuevo: string): string {
  const suma = `Después sumó: ${nuevo}`.slice(0, LARGO);
  const base = (previo ?? "").trim();
  if (!base) return suma;
  const lugar = LARGO - suma.length - 1;
  return lugar > 1 ? `${base.length > lugar ? `${base.slice(0, lugar - 1)}…` : base}\n${suma}` : suma;
}

export function sumarAlPedido(
  abierto: { estado: "pedido" | "listo"; detalle_pedido: string | null; servicios: string[] | null; presupuesto_mencionado: string | null; urgencia: string | null; notas: string | null },
  nuevo: { detalle: string; servicios?: string[]; presupuestoMencionado?: string | null; urgencia?: string | null }
): Record<string, unknown> | null {
  const detalle = nuevo.detalle.trim();
  const yaEstaba = llano(`${abierto.detalle_pedido ?? ""} ${abierto.notas ?? ""}`);
  const servicios = [...new Set([...(abierto.servicios ?? []), ...(nuevo.servicios ?? []).map((x) => String(x).slice(0, 120))])].slice(0, 10);
  const cambios: Record<string, unknown> = {};
  if (llano(detalle) && !yaEstaba.includes(llano(detalle))) {
    if (abierto.estado === "pedido") cambios.detalle_pedido = agregar(abierto.detalle_pedido, detalle);
    else cambios.notas = agregar(abierto.notas, detalle);
  }
  if (servicios.length > (abierto.servicios ?? []).length) cambios.servicios = servicios;
  const monto = nuevo.presupuestoMencionado?.trim().slice(0, 200);
  if (monto && monto !== abierto.presupuesto_mencionado) cambios.presupuesto_mencionado = monto;
  const urgencia = nuevo.urgencia?.trim().slice(0, 200);
  if (urgencia && urgencia !== abierto.urgencia) cambios.urgencia = urgencia;
  return Object.keys(cambios).length ? cambios : null;
}
