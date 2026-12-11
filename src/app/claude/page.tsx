import { requirePageSession } from "@/lib/acceso/pagina";
import { ModosClaude } from "@/components/claude/modos-claude";
import { hayClaveClaude } from "@/lib/claude/cliente";
import "./claude.css";
import "../claude-code/claude-code.css";

export const metadata = { title: "Claude" };
export const dynamic = "force-dynamic";

/**
 * Claude (11/12, ORDENES 19). Pedido del dueño: «haceme un boton que diga claude
 * al lado del de cerebro, separalo de jarvis y todo eso, que sea igual a este
 * claude, que pueda elegir modelo, esfuerzo chat, todo igual». Chat aparte de
 * Jarvis (no ve el panel), con su historial y su tope de gasto (USD 100 al mes).
 *
 * 11/12 (ORDENES 19 y 20): «que sea literalmente como este chat… que ejecute que
 * haga todo todo». Modo «Agente» por defecto (Claude Managed Agents: código,
 * controles, datos del panel con confirmación y Gemini) y «Chat simple».
 */
export default async function ClaudePage() {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  return (
    <main id="claude" className="cl-pagina">
      <ModosClaude hayClave={hayClaveClaude()} />
    </main>
  );
}
