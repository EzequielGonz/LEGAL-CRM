"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FUNDIDO_DESTINOS_MS, PANTALLA_BAJA, TOPE_VUELO_MS, elegirModoIngreso } from "@/lib/inicio/politica";
import { esTeclaSaltar } from "@/lib/entrada";
import { sondearEquipo } from "@/components/inicio/sonda-equipo";
import type { PantallaPin } from "@/components/inicio/texturas";
import { DestinosIngreso } from "./destinos-ingreso";
import { EntradaIngreso } from "./entrada-ingreso";
import { PinLoginForm } from "./pin-login-form";
import { useIngresoPin } from "./usar-ingreso-pin";
import estilos from "./ingreso-pin.module.css";

type EscenaPin = ReturnType<typeof import("@/components/inicio/escena").montarEscenaPin>;

/**
 * Ingreso activo. Un solo formulario pide el PIN, primero como tarjeta y, si el equipo puede, sobre el monitor de
 * Lit Room. Con el PIN validado la cámara llega al monitor y ahí aparecen los dos destinos; el vuelo se saltea con
 * un toque o una tecla y nunca pasa de TOPE_VUELO_MS. Sin escena, los destinos aparecen en el acto.
 */
export function IngresoPin({ configured, next, yaIngreso = false }: { configured: boolean; next: string | null; yaIngreso?: boolean }) {
  const ingreso = useIngresoPin(next, yaIngreso);
  const { pin, cargando, error, fallos, destino, actualizarPin } = ingreso;
  const campo = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const escena = useRef<EscenaPin>(null);
  const pantalla = useRef<PantallaPin>({ cantidad: 0, error: null, estado: "espera" });
  const ultimoFallo = useRef(0);
  const [lista, setLista] = useState(false);
  const [visible, setVisible] = useState(false);
  const [llego, setLlego] = useState(false);
  const apagarEscena = useRef<() => void>(() => {});
  const enEscena = lista && visible;
  const enDestinos = destino !== null && (llego || !enEscena);

  useLayoutEffect(() => {
    const huboFallo = fallos !== ultimoFallo.current;
    pantalla.current = {
      cantidad: pin.length,
      error,
      estado: destino !== null ? "entrando" : cargando ? "verificando" : "espera",
    };
    escena.current?.actualizar(pantalla.current, huboFallo);
    if (huboFallo && document.hasFocus()) campo.current?.focus({ preventScroll: true });
    ultimoFallo.current = fallos;
  }, [pin.length, error, cargando, destino, fallos]);

  useEffect(() => {
    if (!configured || yaIngreso || !canvas.current || window.top !== window.self) return;
    const lienzo = canvas.current;
    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)");
    const baja = window.matchMedia(PANTALLA_BAJA);
    if (reducir.matches || baja.matches || elegirModoIngreso({ ...sondearEquipo(), enMarco: false }) === "plano") return;

    let vigente = true;
    function liberar() {
      vigente = false;
      lienzo.removeEventListener("webglcontextlost", volverAlPlano);
      reducir.removeEventListener("change", revisarPantalla);
      baja.removeEventListener("change", revisarPantalla);
      escena.current?.desmontar();
      escena.current = null;
    }
    function volverAlPlano() {
      if (!vigente) return;
      liberar();
      setLista(false);
    }
    function revisarPantalla() {
      if (reducir.matches || baja.matches) volverAlPlano();
    }
    apagarEscena.current = volverAlPlano;
    lienzo.addEventListener("webglcontextlost", volverAlPlano);
    reducir.addEventListener("change", revisarPantalla);
    baja.addEventListener("change", revisarPantalla);
    import("@/components/inicio/escena").then(({ montarEscenaPin }) => {
      if (vigente) escena.current = montarEscenaPin(lienzo, pantalla.current, () => setLista(true), volverAlPlano);
    }).catch(volverAlPlano);
    return liberar;
  }, [configured, yaIngreso]);

  useEffect(() => {
    // Lo que el navegador haya escrito antes de que la página responda no se pierde.
    if (campo.current?.value) actualizarPin(campo.current.value);
  }, [actualizarPin]);

  useLayoutEffect(() => {
    // Si el plano ya está enviando, que termine ahí.
    if (!lista || visible || cargando) return;
    setVisible(true);
    // El campo es el mismo; solo se toma el foco si no lo tenía nadie.
    if (document.activeElement === document.body) campo.current?.focus({ preventScroll: true });
  }, [lista, visible, cargando]);

  useEffect(() => {
    if (destino === null || enDestinos) return;
    const llegar = () => setLlego(true);
    function alTeclear(evento: KeyboardEvent) {
      // La repetición del Enter que mandó el PIN no cuenta como pedido de saltear.
      if (evento.repeat || evento.ctrlKey || evento.metaKey || evento.altKey || !esTeclaSaltar(evento.key)) return;
      // Sin esto, la misma tecla abriría el destino que recibe el foco.
      evento.preventDefault();
      llegar();
    }
    const tope = window.setTimeout(llegar, TOPE_VUELO_MS);
    window.addEventListener("click", llegar);
    window.addEventListener("keydown", alTeclear);
    escena.current?.entrar(llegar);
    return () => {
      window.clearTimeout(tope);
      window.removeEventListener("click", llegar);
      window.removeEventListener("keydown", alTeclear);
    };
  }, [destino, enDestinos]);

  useEffect(() => {
    if (!enDestinos) return;
    const fin = window.setTimeout(() => apagarEscena.current(), FUNDIDO_DESTINOS_MS);
    return () => window.clearTimeout(fin);
  }, [enDestinos]);

  return (
    <>
      {configured && (
        <div
          className={estilos.habitacion}
          data-visible={enEscena || undefined}
          aria-hidden="true"
          onClick={() => campo.current?.focus({ preventScroll: true })}
        >
          <canvas ref={canvas} />
        </div>
      )}
      {destino === null ? (
        <EntradaIngreso enEscena={enEscena}>
          <PinLoginForm configured={configured} ingreso={ingreso} campo={campo} enEscena={enEscena} />
        </EntradaIngreso>
      ) : enDestinos ? (
        <DestinosIngreso destino={destino} />
      ) : (
        <main>
          {/* Va donde estaba «Ingresar». El clic lo toma la ventana: vale tocar en cualquier lado. */}
          <div className={estilos.acciones}>
            <button type="button" className={estilos.ingresar}>Saltear</button>
          </div>
        </main>
      )}
    </>
  );
}
