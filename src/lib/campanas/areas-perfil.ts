/**
 * Áreas de cada perfil para comprobar campañas (11/12). Es la misma tabla que AREAS_DE_PERFIL de
 * src/lib/cartera-servidor.ts, aparte para no traer el acceso a la base a las reglas puras. Penal sigue en
 * Jurídico: sus campañas archivadas se pueden pausar desde Jurídico.
 */
export const AREAS_DE_PERFIL_CAMPANA: Record<string, string[]> = {
  juridico: ["civil", "penal"],
  agencia_0km: ["agencia_0km"],
  coberturas_medicas: ["coberturas_medicas"],
  marketing: ["marketing"],
};
