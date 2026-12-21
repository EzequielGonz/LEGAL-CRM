"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { elegirModoIngreso } from "@/lib/inicio/politica";
import { sondearEquipo } from "@/components/inicio/sonda-equipo";
import type { PantallaPin } from "@/components/inicio/texturas";
import { EntradaIngreso } from "./entrada-ingreso";
import { FormularioLitRoom } from "./formulario-lit-room";
import { PinLoginForm } from "./pin-login-form";
import { useIngresoPin } from "./usar-ingreso-pin";
import estilos from "./ingreso-pin.module.css";

type EscenaPin = ReturnType<typeof import("@/components/inicio/escena").montarEscenaPin>;

export function IngresoPin({ configured, next }: { configured: boolean; next: string | null }) {
  const ingreso = useIngresoPin(next);
  const { pin, cargando, error, fallos, destino, actualizarPin } = ingreso;
  const campo = useRef<HTMLInputElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const escena = useRef<EscenaPin>(null);
  const pantalla = useRef<PantallaPin>({ cantidad: 0, error: null, estado: "espera" });
  const ultimoFallo = useRef(0);
  const [lista, setLista] = useState(false);
  const [visible, setVisible] = useState(false);
  const enEscena = lista && visible;

  useLayoutEffect(() => {
    const huboFallo = fallos !== ultimoFallo.current;
    pantalla.current = {
      cantidad: pin.length,
      error,
      estado: destino !== null ? "entrando" : cargando ? "verificando" : "espera",
    };
    escena.current?.actualizar(pantalla.current, huboFallo);
    if (huboFallo && enEscena && document.hasFocus()) campo.current?.focus({ preventScroll: true });
    ultimoFallo.current = fallos;
  }, [pin.length, error, cargando, destino, fallos, enEscena]);

  useEffect(() => {
    if (!configured || !canvas.current || window.top !== window.self) return;
    const lienzo = canvas.current;
    const reducir = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reducir.matches || elegirModoIngreso({ ...sondearEquipo(), enMarco: false }) === "plano") return;

    let vigente = true;
    function liberar() {
      vigente = false;
      lienzo.removeEventListener("webglcontextlost", volverAlPlano);
      reducir.removeEventListener("change", cambiarMovimiento);
      escena.current?.desmontar();
      escena.current = null;
    }
    function volverAlPlano() {
      if (!vigente) return;
      liberar();
      setLista(false);
    }
    function cambiarMovimiento() {
      if (reducir.matches) volverAlPlano();
    }
    lienzo.addEventListener("webglcontextlost", volverAlPlano);
    reducir.addEventListener("change", cambiarMovimiento);
    import("@/components/inicio/escena").then(({ montarEscenaPin }) => {
      if (vigente) escena.current = montarEscenaPin(lienzo, pantalla.current, () => setLista(true), volverAlPlano);
    }).catch(volverAlPlano);
    return liberar;
  }, [configured]);

  useLayoutEffect(() => {
    // Si el plano ya está enviando, que termine ahí. Al cambiar de vista, tomar
    // también lo que el navegador pudo haber escrito antes de hidratar o al autocompletar.
    if (!lista || visible || cargando) return;
    if (campo.current) actualizarPin(campo.current.value);
    setVisible(true);
  }, [lista, visible, cargando, actualizarPin]);

  useEffect(() => {
    if (destino === null) return;
    const navegar = () => window.location.assign(destino);
    if (enEscena && escena.current) {
      escena.current.entrar(navegar);
      return;
    }
    const quieto = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    // Navegación completa para que el servidor lea la cookie recién emitida.
    const salida = window.setTimeout(navegar, quieto ? 0 : 480);
    return () => window.clearTimeout(salida);
  }, [destino, enEscena]);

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
      {enEscena ? (
        <FormularioLitRoom ingreso={ingreso} campo={campo} />
      ) : (
        <EntradaIngreso>
          <PinLoginForm configured={configured} ingreso={ingreso} campo={campo} />
        </EntradaIngreso>
      )}
    </>
  );
}
