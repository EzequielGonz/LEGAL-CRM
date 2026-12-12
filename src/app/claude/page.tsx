import Link from "next/link";
import { requirePageSession } from "@/lib/acceso/pagina";
import { ChatClaude } from "@/components/claude/chat-claude";
import { hayClaveClaude } from "@/lib/claude/cliente";
import "./claude.css";
import "./inicio.css";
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
 * haga todo todo». El agente (Claude Managed Agents: código, controles, datos
 * del panel con confirmación y Gemini) trabaja por defecto.
 *
 * 11/12: «por qué pusiste 3 botones de claude, simplificalo en uno solo… así
 * literal como esta aplicación». Una sola pantalla, sin pestañas: una lista con
 * chats y sesiones del agente, una caja con el modelo adentro (que decide si
 * trabaja el agente o responde la charla) y «Abrir en claude.ai/code» en «⋯».
 * `/claude-code` redirige acá; `modos-claude.tsx` queda sin uso.
 */
export default async function ClaudePage() {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  return (
    <main id="claude" className="cl-pagina">
      <nav className="cl-arriba" aria-label="Claude">
        <Link href="/perfiles" prefetch={false} className="cl-volver">
          ← Panel
        </Link>
        <span className="cl-marca">Claude</span>
      </nav>
      <ChatClaude hayClave={hayClaveClaude()} />
    </main>
  );
}
