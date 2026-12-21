"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import { clasesBoton } from "@/components/premium/boton";
import { useDialogo } from "@/components/ui/use-dialogo";

export interface CampoConfirmacion {
  etiqueta: string;
  valorInicial?: string;
  tipo?: "text" | "number";
  placeholder?: string;
  obligatorio?: boolean;
}

export interface OpcionesConfirmacion {
  titulo: string;
  /** Los saltos `\n\n` se muestran como párrafos separados. */
  texto?: string;
  /** Verbo del botón principal: «Desconectar», «Archivar», «Guardar»… */
  confirmar: string;
  cancelar?: string;
  /** Botón principal en rojo (desconectar, archivar). */
  peligro?: boolean;
  campo?: CampoConfirmacion;
}

/** `null` = canceló; `true` = confirmó sin campo; texto = lo escrito en el campo. */
export type ResultadoConfirmacion = string | true | null;

interface DialogoConfirmarProps {
  opciones: OpcionesConfirmacion;
  alResolver: (resultado: ResultadoConfirmacion) => void;
}

/**
 * Diálogo de confirmación propio de la aplicación (reemplaza a
 * `window.confirm` y `window.prompt`). Se monta en `document.body` con el
 * mismo comportamiento modal que los demás diálogos (`useDialogo`).
 */
export function DialogoConfirmar({ opciones, alResolver }: DialogoConfirmarProps) {
  const { titulo, texto, confirmar, cancelar = "Cancelar", peligro = false, campo } = opciones;
  const idTitulo = useId();
  const idTexto = useId();
  const idCampo = useId();
  const [valor, setValor] = useState(campo?.valorInicial ?? "");
  const campoRef = useRef<HTMLInputElement | null>(null);
  const cancelarDialogo = useCallback(() => alResolver(null), [alResolver]);
  // Si hay riesgo, el primer Enter tiene que cancelar. Con campo, empieza en el campo.
  const dialogoRef = useDialogo<HTMLDivElement>(true, cancelarDialogo, { enfocarPrimero: peligro && !campo });

  // Con campo, el foco inicial va al campo (después del foco que pone useDialogo).
  useEffect(() => {
    if (!campo) return;
    const t = window.setTimeout(() => {
      campoRef.current?.focus({ preventScroll: true });
      campoRef.current?.select();
    }, 0);
    return () => window.clearTimeout(t);
  }, [campo]);

  const bloqueado = !!campo?.obligatorio && valor.trim() === "";

  function aceptar() {
    if (bloqueado) return;
    alResolver(campo ? valor : true);
  }

  const parrafos = texto ? texto.split(/\n\n+/) : [];
  // El diálogo se monta en <body> (fuera del panel): conserva la paleta del perfil.
  const tema = document.querySelector("[data-tema]")?.getAttribute("data-tema") ?? undefined;

  return createPortal(
    <div
      data-portal-dialogo=""
      data-tema={tema}
      className="dialogo-velo fixed inset-0 z-[var(--z-dialogo)] flex items-center justify-center p-4"
      style={{ paddingBottom: "max(1rem, env(safe-area-inset-bottom))" }}
      onClick={cancelarDialogo}
    >
      <div
        ref={dialogoRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={parrafos.length ? idTexto : undefined}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        className="dialogo-caja max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-6 text-[var(--e-texto)] [box-shadow:var(--e-sombra-alta)]"
      >
        <h2 id={idTitulo} className="text-lg font-semibold [overflow-wrap:anywhere]">
          {titulo}
        </h2>
        {parrafos.length > 0 && (
          <div id={idTexto} className="mt-2 space-y-2 text-sm text-[var(--e-texto-2)] [overflow-wrap:anywhere]">
            {parrafos.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        )}
        {campo && (
          <label htmlFor={idCampo} className="mt-4 block text-sm">
            <span className="font-medium">{campo.etiqueta}</span>
            <input
              id={idCampo}
              ref={campoRef}
              type={campo.tipo ?? "text"}
              inputMode={campo.tipo === "number" ? "numeric" : undefined}
              min={campo.tipo === "number" ? 0 : undefined}
              value={valor}
              placeholder={campo.placeholder}
              required={!!campo.obligatorio}
              onChange={(e) => setValor(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  aceptar();
                }
              }}
              className="tactil mt-1 block w-full rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 text-base text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)]"
            />
          </label>
        )}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <button type="button" onClick={cancelarDialogo} className={clasesBoton("secundario")}>
            {cancelar}
          </button>
          <button
            type="button"
            onClick={aceptar}
            disabled={bloqueado}
            title={bloqueado ? "Completá el campo obligatorio para continuar" : undefined}
            className={clasesBoton(peligro ? "peligro" : "primario")}
          >
            {confirmar}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}

/**
 * Uso: `const { pedir, dialogo } = useConfirmacion();` y renderizar
 * `{dialogo}` una vez. `await pedir({...})` devuelve `null` si la persona
 * cancela, `true` si confirma sin campo o el texto escrito si hay campo.
 */
export function useConfirmacion() {
  const [pendiente, setPendiente] = useState<OpcionesConfirmacion | null>(null);
  const resolverRef = useRef<((r: ResultadoConfirmacion) => void) | null>(null);

  const pedir = useCallback((opciones: OpcionesConfirmacion) => {
    // Si había otro diálogo abierto, se lo da por cancelado.
    resolverRef.current?.(null);
    return new Promise<ResultadoConfirmacion>((resolver) => {
      resolverRef.current = resolver;
      setPendiente(opciones);
    });
  }, []);

  const resolver = useCallback((r: ResultadoConfirmacion) => {
    const f = resolverRef.current;
    resolverRef.current = null;
    setPendiente(null);
    f?.(r);
  }, []);

  useEffect(
    () => () => {
      resolverRef.current?.(null);
      resolverRef.current = null;
    },
    []
  );

  const dialogo = pendiente ? <DialogoConfirmar opciones={pendiente} alResolver={resolver} /> : null;
  return { pedir, dialogo };
}

/**
 * Reemplazo directo de `window.confirm` (15/11) para los lugares que no
 * pueden montar `{dialogo}`: abre `DialogoConfirmar` en un contenedor propio
 * y devuelve `true` si la persona confirma. El foco vuelve solo al control
 * que lo abrió.
 */
export function pedirConfirmacion(opciones: OpcionesConfirmacion): Promise<boolean> {
  return new Promise((resolver) => {
    const host = document.createElement("div");
    document.body.appendChild(host);
    const raiz = createRoot(host);
    const terminar = (r: ResultadoConfirmacion) => {
      resolver(r !== null);
      // Se desmonta fuera del evento que lo cerró.
      window.setTimeout(() => {
        raiz.unmount();
        host.remove();
      }, 0);
    };
    raiz.render(<DialogoConfirmar opciones={opciones} alResolver={terminar} />);
  });
}
