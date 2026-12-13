/** La rama de evaluación puede compartir servicios con el panel. Solo lectura hasta separar los datos. */
export function esPreviewPanel() {
  return process.env.VERCEL_ENV === "preview" && process.env.VERCEL_GIT_COMMIT_REF === "codex/panel-conectado-preview";
}

export function permitePreview(ruta: string, metodo: string) {
  const path = ruta.replace(/\/+$/, "");
  if (path === "/api/campaigns/tick" || path.startsWith("/api/webhooks/") ||
      path === "/api/oficina/gemini-tanda" || path === "/api/oficina/empresa/latido" ||
      path === "/api/agentes/entrenamiento/latido" || path === "/api/cerebro/informe-semanal") return false;
  if (metodo === "GET" || metodo === "HEAD" || metodo === "OPTIONS") return true;
  return metodo === "POST" && ["/api/acceso/ingresar", "/api/acceso/salir", "/api/cerebro/central"].includes(path);
}
