import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

/**
 * /claude-code redirige a /claude (11/12, pedido del dueño: «por qué pusiste 3
 * botones de claude, simplificalo en uno solo»). Hay un solo Claude: el agente
 * que hace los cambios y el chat viven en la misma pantalla.
 *
 * Nada se borra: la pantalla vieja de Claude Code sigue en
 * `src/components/claude-code/claude-code.tsx` y `./claude-code.css` (este CSS lo
 * sigue importando /claude para el panel de cambios). Sus rutas de la API
 * (`/api/claude-code/**`) siguen andando: las usa el panel de archivos
 * cambiados del agente. Para volver a mostrarla, restaurar esta página desde
 * el historial de git (commit anterior a este cambio).
 */
export default function ClaudeCodePage() {
  redirect("/claude");
}
