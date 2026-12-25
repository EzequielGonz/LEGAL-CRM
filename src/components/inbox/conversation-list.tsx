"use client";

import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cifrasDeGrupos, grupoAbierto, siguienteDe } from "@/components/chats/estado";
import { BuscarEnTodas, FiltrosTodas, Interruptor } from "@/components/chats/filtros-todas";
import { Grupos, NOMBRE_GRUPO } from "@/components/chats/grupos";
import { AvisoSinChat, CabezaDeParte, ListaGrupo, PieDeLista } from "@/components/chats/lista-grupo";
import { useConteos, useListaChats } from "@/components/chats/use-lista";
import { useLugar } from "@/components/chats/use-lugar";
import { armarDireccion, leerDireccion, type DireccionChats } from "@/lib/chats/direccion";
import type { GrupoChats } from "@/lib/chats/tipos";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import type { SlugPerfil } from "@/lib/marca";
import { conVolver } from "@/lib/navegacion";
import "@/app/chats-campanas.css";

/**
 * La lista de Chats de un negocio, en cinco grupos (25/12, plano 04 · 3.4). Acá solo se une la dirección con los
 * datos: el dibujo está en `src/components/chats/` y las reglas, en `estado.ts` y `filas.ts` de esa carpeta.
 */
export function ConversationList({ perfil }: { perfil: SlugPerfil }) {
  const { id: idAbierto } = useParams<{ id?: string }>();
  const router = useRouter();
  const consulta = useSearchParams().toString();
  const pedida = useMemo(() => leerDireccion(new URLSearchParams(consulta)), [consulta]);
  const ruta = idAbierto ? `${listaDeChats(perfil)}/${idAbierto}` : listaDeChats(perfil);

  // Con un chat abierto se cambia la lista de al lado y el chat queda, con su «Volver».
  const volver = idAbierto ? new URLSearchParams(consulta).get("volver") : null;
  const enlace = (d: Partial<DireccionChats>) => conVolver(armarDireccion(d, ruta), volver);

  const conteos = useConteos(perfil, pedida.penal);
  const { vista, recargar } = useListaChats({
    perfil,
    direccion: pedida,
    alElegirGrupo: (grupo) => {
      // Se parte de la dirección de este momento: el chat abierto pudo haberle sacado algo (`panel`).
      const p = new URLSearchParams(window.location.search);
      p.set("grupo", grupo);
      router.replace(`${ruta}?${p}`, { scroll: false });
    },
    alCambiar: conteos.recargar,
  });

  const abierto = grupoAbierto(pedida, vista);
  const direccion = useMemo<DireccionChats>(() => ({ ...pedida, grupo: abierto ?? "auto" }), [pedida, abierto]);
  const cifras = cifrasDeGrupos(conteos.vista, vista, direccion);
  const siguiente = conteos.vista.carga === "error" ? null : siguienteDe(conteos.vista.datos?.proximos, idAbierto);
  const cambiar = (cambio: Partial<DireccionChats>) => router.push(enlace({ ...direccion, pagina: 1, ...cambio }), { scroll: false });
  const delGrupo = (grupo: GrupoChats) => enlace({ grupo, q: direccion.q, penal: direccion.penal });

  const caja = useRef<HTMLDivElement>(null);
  const { alDesplazar, alAbrir } = useLugar({ caja, perfil, grupo: abierto, lista: armarDireccion(direccion), hayFilas: !!vista.datos, hayChat: !!idAbierto });

  const [q, setQ] = useState(pedida.q ?? "");
  useEffect(() => setQ(pedida.q ?? ""), [pedida.q]);

  // Las antigüedades («hace 5 min») avanzan aunque la lista no cambie.
  const [ahoraMs, setAhoraMs] = useState(() => Date.now());
  useEffect(() => {
    const reloj = setInterval(() => setAhoraMs(Date.now()), 60_000);
    return () => clearInterval(reloj);
  }, []);

  const [aviso, setAviso] = useState("");
  const ponerAlDia = useRef(() => {});
  useEffect(() => {
    ponerAlDia.current = () => {
      recargar();
      conteos.recargar();
    };
  });
  const alResolver = useCallback((mensaje: string) => {
    setAviso(mensaje);
    ponerAlDia.current();
  }, []);

  return (
    // En el celular, lista o chat, uno por vez (el chat tiene su «Volver»); desde 768 px, lado a lado.
    <div
      data-accion-pantalla={siguiente ? "Siguiente" : undefined}
      data-accion-href={siguiente ?? undefined}
      className={`cc ${idAbierto ? "hidden md:flex" : "flex"} h-full min-h-0 w-full shrink-0 flex-col border-r border-[var(--e-borde)] bg-[var(--e-superficie)] md:w-80 2xl:w-96`}
    >
      <div className="space-y-2 border-b border-[var(--e-borde)] p-2">
        <form
          role="search"
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            cambiar({ q: q.trim() || null });
          }}
        >
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              // La cruz del campo no manda el formulario: vaciarlo saca la búsqueda.
              if (!e.target.value && direccion.q) cambiar({ q: null });
            }}
            enterKeyHint="search"
            placeholder="Buscar nombre o teléfono"
            aria-label="Buscar por nombre o teléfono"
            className="min-h-11 w-full min-w-0 flex-1 rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 text-base text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
          />
          {perfil === "juridico" ? (
            <Interruptor puesto={direccion.penal} alTocar={() => cambiar({ penal: !direccion.penal, area: null })}>
              Penal
            </Interruptor>
          ) : null}
        </form>
        <Grupos abierto={abierto} cifras={cifras} enlace={delGrupo} />
        {abierto === "todas" ? <FiltrosTodas perfil={perfil} direccion={direccion} alCambiar={cambiar} /> : null}
        <BuscarEnTodas busqueda={direccion.q} grupo={abierto} alBuscar={() => cambiar({ grupo: "todas" })} />
      </div>

      <h2 className="sr-only">{abierto ? NOMBRE_GRUPO[abierto] : "Cargando"}</h2>
      <p role="status" className={aviso ? "border-b border-[var(--e-borde)] px-3 py-2 text-sm text-[var(--e-texto)]" : "sr-only"}>
        {aviso}
      </p>
      <div
        ref={caja}
        onScroll={alDesplazar}
        onClickCapture={(e) => {
          const fila = (e.target as Element).closest<HTMLElement>("[data-fila]")?.dataset.fila;
          if (fila) alAbrir(fila);
        }}
        // En el celular Jarvis flota sobre esta esquina: con este resto, el botón de la última fila se puede destapar.
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain max-md:pb-16"
      >
        <CabezaDeParte direccion={direccion} total={vista.datos?.total} hrefTodos={enlace({ grupo: direccion.grupo, q: direccion.q, penal: direccion.penal })} />
        <AvisoSinChat cuantos={vista.datos?.sinChat ?? 0} href={enlace({ grupo: "todas", atencion: "esperan" })} />
        <ListaGrupo
          vista={vista}
          haySeguimiento={!!cifras.seguimiento}
          salidas={{ seguimiento: enlace({ grupo: "seguimiento" }), todas: enlace({ grupo: "todas" }), sinFiltros: enlace({ grupo: direccion.grupo }) }}
          alReintentar={() => ponerAlDia.current()}
          idAbierto={idAbierto}
          perfil={perfil}
          direccion={direccion}
          ahoraMs={ahoraMs}
          alResolver={alResolver}
        />
      </div>
      <PieDeLista datos={vista.datos} alIrA={(pagina) => cambiar({ pagina })} />
    </div>
  );
}
