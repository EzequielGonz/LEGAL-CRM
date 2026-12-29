"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { useDialogo } from "@/components/ui/use-dialogo";
import { perfilDeLaPantalla } from "@/components/ayuda/eventos";
import { seccionesDePerfil } from "@/lib/menu";
import { hrefDeDestino, leerAtajo, tablaDeAtajos, type SecuenciaAtajo } from "@/lib/atajos";

/** Un campo donde se escribe: ahí no actúa ningún atajo (guía §5). */
const CAMPOS = 'input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="combobox"], [role="textbox"]';

/** Pantallas que usan las letras para moverse por una escena 3D: ahí las letras sueltas no son atajos. */
const CON_TECLAS_PROPIAS = ["/oficina"];

/**
 * Atajos globales (19/12, guía §5): G y después H, C, P u O; «?» para ver la tabla; Ctrl+Mayús+O (⌘⇧O) para
 * «Nuevo». Ctrl+K y Ctrl+J los atienden la búsqueda y Jarvis; Esc, cada diálogo. Se monta una vez en AyudaGlobal.
 * Si una pantalla ya atendió la tecla (el chat de Claude usa «?» y Ctrl+Mayús+O), acá no se hace nada.
 */
export function AtajosGlobales() {
  const router = useRouter();
  const pathname = usePathname() ?? "/";
  const [ayuda, setAyuda] = useState(false);
  const [aviso, setAviso] = useState("");
  const secuencia = useRef<SecuenciaAtajo>(null);

  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing || e.repeat) return;
      const objetivo = e.target instanceof Element ? e.target : null;
      const enCampo = Boolean(objetivo?.closest(CAMPOS)) || objetivo instanceof HTMLCanvasElement;
      // Con un diálogo abierto (la búsqueda, «Más», una confirmación) los atajos esperan a que se cierre.
      const hayDialogo = Boolean(document.querySelector('[aria-modal="true"]'));
      const conTeclasPropias = CON_TECLAS_PROPIAS.some((p) => pathname === p || pathname.startsWith(`${p}/`));
      const sinModificador = !e.ctrlKey && !e.metaKey && !e.altKey;
      if (hayDialogo || (conTeclasPropias && sinModificador)) {
        secuencia.current = null;
        return;
      }
      const { accion, secuencia: siguiente } = leerAtajo(e, secuencia.current, Date.now(), enCampo);
      secuencia.current = siguiente;
      if (!accion) return;
      if (accion.tipo === "esperar") return;
      e.preventDefault();
      if (accion.tipo === "ayuda") {
        setAyuda(true);
        return;
      }
      if (accion.tipo === "nuevo") {
        setAviso(activarNuevo() ? "" : "En esta pantalla no hay nada nuevo para crear con el atajo.");
        return;
      }
      const slug = perfilDeLaPantalla();
      const href = hrefDeDestino(accion.destino, slug ? seccionesDePerfil(slug) : null);
      if (href) router.push(href);
      else setAviso("Entrá a un perfil para usar este atajo: Hoy, Chats y Contactos son de cada perfil.");
    };
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [pathname, router]);

  // El aviso se lee una vez y se limpia, para que el mismo texto se vuelva a anunciar la próxima vez.
  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(""), 4000);
    return () => window.clearTimeout(t);
  }, [aviso]);

  return (
    <>
      <p className="sr-only" role="status" aria-live="polite">
        {aviso}
      </p>
      {ayuda ? <DialogoAtajos alCerrar={() => setAyuda(false)} /> : null}
    </>
  );
}

/**
 * «Nuevo» de la pantalla: el primer elemento visible con `data-atajo-nuevo`. Si es un botón o un enlace, se
 * activa; si es un formulario o una sección (`data-atajo-nuevo="campo"`), se lleva el foco a su primer campo.
 */
function activarNuevo(): boolean {
  const marcados = Array.from(document.querySelectorAll<HTMLElement>("[data-atajo-nuevo]"));
  const el = marcados.find((m) => m.getClientRects().length > 0 && !m.closest("[inert], [aria-hidden='true']"));
  if (!el) return false;
  if (el.matches("button, a[href], summary")) {
    el.click();
    return true;
  }
  const campo = el.dataset.atajoNuevo === "campo"
    ? el.querySelector<HTMLElement>('input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled])')
    : null;
  if (campo) {
    campo.scrollIntoView({ block: "center", behavior: "auto" });
    campo.focus();
    return true;
  }
  const boton = el.querySelector<HTMLElement>("button:not([disabled]), a[href]");
  if (!boton) return false;
  boton.click();
  return true;
}

function esMac(): boolean {
  return /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent);
}

/** Diálogo «?»: la tabla de atajos. Mismo marco que la búsqueda (oscuro y claro, foco adentro, Esc cierra). */
function DialogoAtajos({ alCerrar }: { alCerrar: () => void }) {
  const ref = useDialogo<HTMLDivElement>(true, alCerrar, { enfocarPrimero: true });
  const idTitulo = useId();
  const filas = tablaDeAtajos(esMac());
  return createPortal(
    <div data-portal-dialogo="" className="paleta-capa">
      <div data-no-inerte="" className="paleta-velo" aria-hidden="true" onClick={alCerrar} />
      <div ref={ref} role="dialog" aria-modal="true" aria-labelledby={idTitulo} className="paleta atajos" tabIndex={-1}>
        <div className="paleta-campo atajos-cabeza">
          <h2 id={idTitulo} className="atajos-titulo">
            Atajos de teclado
          </h2>
          <button type="button" onClick={alCerrar} className="paleta-cerrar" aria-label="Cerrar los atajos">
            <span className="paleta-cerrar-tecla" aria-hidden="true">Esc</span>
            <span className="paleta-cerrar-texto" aria-hidden="true">Cerrar</span>
          </button>
        </div>
        <table className="atajos-tabla">
          <caption className="sr-only">Atajo y qué hace</caption>
          <thead className="sr-only">
            <tr>
              <th scope="col">Atajo</th>
              <th scope="col">Qué hace</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((f) => (
              <tr key={f.texto}>
                <th scope="row" className="atajos-teclas">
                  {f.teclas.map((t, i) => (
                    <kbd key={`${t}-${i}`}>{t}</kbd>
                  ))}
                </th>
                <td>{f.texto}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="paleta-pie">Ningún atajo actúa mientras escribís en un campo. G y la letra, una después de la otra.</p>
      </div>
    </div>,
    document.body,
  );
}
