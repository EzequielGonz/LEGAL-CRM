/**
 * Títulos de la pantalla de Salud (4/12 · auditoría, W074). Antes las fallas de las últimas 24 horas
 * (por ejemplo, 16 seguimientos que no salieron) no contaban para el título: la tarjeta decía
 * «Lo demás está en orden» y la falla quedaba escondida en «Ver más». Pura.
 */
export function titulosDeSalud(e: { rojos: number; amarillos: number; fallas: number; total: number; sinLectura?: boolean }): { pantalla: string; tarjeta: string; vacio: string } {
  const hayParaRevisar = e.amarillos > 0 || e.fallas > 0;
  // 20/12: si una lectura falló no se puede decir «todo en orden»: un error de lectura no es «sin fallas».
  if (e.sinLectura && !e.rojos && !hayParaRevisar) {
    return { pantalla: "No pudimos leer todo", tarjeta: "Falta leer una parte", vacio: "No pudimos leer una parte de los controles, así que no podemos decir que esté todo en orden." };
  }
  return {
    pantalla: e.rojos ? "Hay algo que frena el trabajo" : hayParaRevisar ? "Nada frena el trabajo" : "Todo en orden",
    tarjeta: hayParaRevisar ? "Para revisar" : e.rojos ? "Lo demás está en orden" : e.total === 0 ? "Sin controles para leer" : "Todo en orden",
    vacio: e.rojos ? "Fuera de lo de arriba, nada más para revisar." : "No hay nada para arreglar ahora.",
  };
}
