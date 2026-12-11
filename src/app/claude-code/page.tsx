import Link from "next/link";
import { requirePageSession } from "@/lib/acceso/pagina";
import { ClaudeCode } from "@/components/claude-code/claude-code";
import { hayClaveClaude } from "@/lib/claude/cliente";
import { hayTokenGithub } from "@/lib/github/repo";
import "../claude/claude.css";
import "./claude-code.css";

export const metadata = { title: "Claude Code" };
export const dynamic = "force-dynamic";

/**
 * Claude Code en el panel (11/12, ORDENES 20). Pedido del dueño: «desde el
 * mismo panel que pueda usarte como aca… y pueda editar absolutamente todo» ·
 * «replica este mismo claude en el panel. literalmente». Un agente programador
 * que trabaja sobre el repo en una rama nueva por sesión; los dueños publican
 * en main con respaldo previo. No toca la base, Vercel ni las claves.
 */
export default async function ClaudeCodePage() {
  const sesion = await requirePageSession();
  if (!sesion.ok) return sesion.fallback;
  return (
    <main id="claude-code" className="cl-pagina">
      <nav className="cl-arriba" aria-label="Volver">
        <Link href="/perfiles" prefetch={false} className="cl-volver">
          ← Panel
        </Link>
        <span className="cl-marca">Claude Code</span>
        <Link href="/claude" prefetch={false} className="cl-volver cc-arriba-enlace">
          Chat de Claude
        </Link>
      </nav>
      <ClaudeCode hayClave={hayClaveClaude()} hayToken={hayTokenGithub()} />
    </main>
  );
}
