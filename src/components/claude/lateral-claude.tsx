"use client";
/**
 * Parte de arriba de la barra izquierda de /claude (12/12): el menú corto (Inicio, Chats, Agente, Cerebro, Conexiones) y los
 * proyectos (los cuatro perfiles y lo general). Los proyectos son enlaces a su panel: cada rubro va separado y los chats no
 * mezclan datos de un perfil con otro.
 */
import Link from "next/link";
import { PROYECTOS_CLAUDE } from "@/lib/claude/inicio";

export type VistaLateral = "inicio" | "chats" | "agente";

export function MenuLateral({ activa, alElegir }: { activa: VistaLateral | null; alElegir: (v: VistaLateral) => void }) {
  const boton = (v: VistaLateral, texto: string) => (
    <li>
      <button type="button" className={`cl-lat-enlace${activa === v ? " cl-lat-activo" : ""}`} aria-current={activa === v ? "page" : undefined} onClick={() => alElegir(v)}>
        {texto}
      </button>
    </li>
  );
  return (
    <nav className="cl-lat-menu" aria-label="Claude">
      <ul className="cl-lat-lista">
        {boton("inicio", "Inicio")}
        {boton("chats", "Chats")}
        {boton("agente", "Agente")}
        <li>
          <Link href="/cerebro" prefetch={false} className="cl-lat-enlace">
            Cerebro<span className="cl-lat-rotulo"> · contexto y memoria</span>
          </Link>
        </li>
        <li>
          <Link href="/configuracion#conexiones" prefetch={false} className="cl-lat-enlace">
            Conexiones<span className="cl-lat-rotulo"> · Supabase, Vercel, GitHub, Gemini</span>
          </Link>
        </li>
      </ul>
    </nav>
  );
}

export function ProyectosLateral() {
  return (
    <section className="cl-proy" aria-labelledby="cl-proy-titulo">
      <h2 id="cl-proy-titulo" className="cl-lat-titulo">
        Proyectos
      </h2>
      <ul className="cl-lat-lista">
        {PROYECTOS_CLAUDE.map((p) => (
          <li key={p.clave}>
            <Link href={p.href} prefetch={false} className="cl-lat-enlace cl-proy-enlace" data-perfil={p.slug ?? "general"}>
              <span className="cl-proy-marca" aria-hidden="true" />
              <span className="cl-proy-nombre">{p.nombre}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
