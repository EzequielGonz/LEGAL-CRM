import Link from "next/link";
import { requirePageSession } from "@/lib/acceso/pagina";
import { ChatClaude } from "@/components/claude/chat-claude";
import { hayClaveClaude } from "@/lib/claude/cliente";
import "./claude.css";

export const metadata = { title: "Claude" };
export const dynamic = "force-dynamic";

/**
 * Claude (11/12, ORDENES 19). Pedido del dueño: «haceme un boton que diga claude
 * al lado del de cerebro, separalo de jarvis y todo eso, que sea igual a este
 * claude, que pueda elegir modelo, esfuerzo chat, todo igual». Chat aparte de
 * Jarvis (no ve el panel), con su historial y su tope de gasto (USD 100 al mes).
 */
export default async function ClaudePage() {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  return (
    <main id="claude" className="cl-pagina">
      <nav className="cl-arriba" aria-label="Volver">
        <Link href="/perfiles" prefetch={false} className="cl-volver">
          ← Panel
        </Link>
        <span className="cl-marca">Claude</span>
        <Link href="/claude-code" prefetch={false} className="cl-volver" style={{ marginLeft: "auto", fontSize: "0.875rem" }}>
          Claude Code en el panel
        </Link>
      </nav>
      <ChatClaude hayClave={hayClaveClaude()} />
    </main>
  );
}
