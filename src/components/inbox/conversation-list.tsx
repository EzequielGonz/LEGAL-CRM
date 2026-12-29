"use client";

import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { irEnLaLista } from "@/components/chats/enlace-de-lista";
import { cifrasDeGrupos, componer, grupoAbierto, siguienteDe, type CambioDeDireccion } from "@/components/chats/estado";
import { enlaceAca, origenDe } from "@/components/chats/filas";
import { BuscarEnTodas, FiltrosTodas, Interruptor } from "@/components/chats/filtros-todas";
import { Grupos, NOMBRE_GRUPO } from "@/components/chats/grupos";
import { AvisoSinChat, CabezaDeParte, ListaGrupo, PieDeLista } from "@/components/chats/lista-grupo";
import { useGrupoElegido } from "@/components/chats/use-grupo-elegido";
import { useConteos, useListaChats } from "@/components/chats/use-lista";
import { useLugar } from "@/components/chats/use-lugar";
import { armarDireccion, leerDireccion, type DireccionChats } from "@/lib/chats/direccion";
import type { GrupoChats } from "@/lib/chats/tipos";
import type { SlugPerfil } from "@/lib/marca";
import { etiquetaVolver } from "@/lib/navegacion";
import "@/app/chats-campanas.css";

/** Cuánto queda a la vista «Listo: … quedó hecho.». */
const AVISO_MS = 8_000;

/**
 * La lista de Chats de un negocio, en cinco grupos (25/12, plano 04 · 3.4). Acá solo se une la dirección con los
 * datos: el dibujo está en `src/components/chats/` y las reglas, en `estado.ts` y `filas.ts` de esa carpeta.
 */
export function ConversationList({ perfil }: { perfil: SlugPerfil }) {
  const { id: idAbierto } = useParams<{ id?: string }>();
  const consulta = useSearchParams().toString();
  const volver = useMemo(() => new URLSearchParams(consulta).get("volver"), [consulta]);
  const { origen, porLaLista } = origenDe(volver, perfil);

  const { elegido, alElegirGrupo } = useGrupoElegido(consulta);
  const pedida = useMemo(() => {
    const d = leerDireccion(new URLSearchParams(consulta));
    return d.grupo === "auto" && elegido ? { ...d, grupo: elegido } : d;
  }, [consulta, elegido]);
  const conteos = useConteos(perfil, pedida.penal);
  const { vista, pie, recargar } = useListaChats({ perfil, direccion: pedida, alElegirGrupo, alCambiar: conteos.recargar });

  const abierto = grupoAbierto(pedida, vista);
  const direccion = useMemo<DireccionChats>(() => ({ ...pedida, grupo: abierto ?? "auto" }), [pedida, abierto]);
  const cifras = cifrasDeGrupos(conteos.vista, vista, direccion);
  const siguiente = conteos.vista.carga === "error" ? null : siguienteDe(conteos.vista.datos?.proximos, idAbierto);

  const enlace = (d: Partial<DireccionChats>) => enlaceAca(perfil, d, idAbierto, volver);
  const cambiar = (cambio: CambioDeDireccion) => {
    const p = new URLSearchParams(window.location.search);
    irEnLaLista(enlaceAca(perfil, componer(p, abierto, cambio), idAbierto, p.get("volver")));
  };
  // Al cambiar de grupo siguen la búsqueda y Penal; los filtros propios del grupo, no.
  const soloGrupo = (grupo: GrupoChats) => (d: DireccionChats) => ({ grupo, tramo: null, motivo: null, causa: null, atencion: null, base: null, respuesta: null, area: null, canal: null, q: d.q });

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
  useEffect(() => setAviso(""), [abierto]);
  useEffect(() => {
    if (!aviso) return;
    const reloj = setTimeout(() => setAviso(""), AVISO_MS);
    return () => clearTimeout(reloj);
  }, [aviso]);

  const ponerAlDia = useRef(() => {});
  /** Se tocó un botón que desaparece al salir bien: el foco pasa a la lista en vez de perderse. */
  const devolverFoco = useRef(false);
  useEffect(() => {
    ponerAlDia.current = () => {
      devolverFoco.current = true;
      recargar();
      conteos.recargar();
    };
  });
  useEffect(() => {
    if (!devolverFoco.current || vista.pidiendo) return;
    devolverFoco.current = false;
    if (document.activeElement === document.body) caja.current?.focus({ preventScroll: true });
  }, [vista]);
  const alResolver = useCallback((mensaje: string) => {
    setAviso(mensaje);
    ponerAlDia.current();
  }, []);

  const etiqueta = etiquetaVolver(origen);
  const pasarPagina = (paginas: 1 | -1) => cambiar((d) => ({ pagina: Math.max(1, d.pagina + paginas) }));

  return (
    // En el celular, lista o chat, uno por vez (el chat tiene su «Volver»); desde 768 px, lado a lado.
    <div
      data-accion-pantalla={siguiente ? "Siguiente" : undefined}
      data-accion-href={siguiente ?? undefined}
      className={`cc ${idAbierto ? "hidden md:flex" : "flex"} h-full min-h-0 w-full shrink-0 flex-col border-r border-[var(--e-borde)] bg-[var(--e-superficie)] md:w-80 2xl:w-96`}
    >
      <div className="space-y-2 border-b border-[var(--e-borde)] p-2 max-md:space-y-1 max-md:py-1">
        <form
          role="search"
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            cambiar({ q: q.trim() || null });
          }}
        >
          {/* Va en este renglón para no sumar alto. Si el chat se abrió directo desde afuera, el «Volver» es del chat. */}
          {origen && (!idAbierto || porLaLista) ? (
            <Link
              prefetch={false}
              href={origen}
              // «Volver a la lista» es para quien viene de otra lista: acá confundiría.
              aria-label={etiqueta === "Volver a la lista" ? "Volver a donde estabas" : etiqueta}
              title={etiqueta === "Volver a la lista" ? "Volver a donde estabas" : etiqueta}
              className="inline-flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-1 text-sm font-medium text-[var(--e-texto-2)] hover:text-[var(--e-texto)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--e-foco)]"
            >
              <span aria-hidden="true">←</span> Volver
            </Link>
          ) : null}
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              // La cruz del campo no manda el formulario: vaciarlo saca la búsqueda.
              if (!e.target.value && direccion.q) cambiar({ q: null });
            }}
            enterKeyHint="search"
            placeholder={origen && perfil === "juridico" ? "Buscar" : "Buscar nombre o teléfono"}
            aria-label="Buscar por nombre o teléfono"
            className="min-h-11 w-full min-w-0 flex-1 rounded-lg border border-[var(--e-control)] bg-[var(--e-superficie-2)] px-3 text-base text-[var(--e-texto)] placeholder:text-[var(--e-texto-3)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
          />
          {perfil === "juridico" ? (
            <Interruptor puesto={direccion.penal} alTocar={() => cambiar((d) => ({ penal: !d.penal, area: null }))}>
              Penal
            </Interruptor>
          ) : null}
        </form>
        <Grupos abierto={abierto} cifras={cifras} enlace={(grupo) => enlace({ grupo, q: direccion.q, penal: direccion.penal })} alElegir={(grupo) => cambiar(soloGrupo(grupo))} />
        {abierto === "todas" ? <FiltrosTodas perfil={perfil} direccion={direccion} alCambiar={cambiar} /> : null}
        <BuscarEnTodas busqueda={direccion.q} grupo={abierto} alBuscar={() => cambiar({ grupo: "todas" })} />
      </div>

      <h2 className="sr-only">{abierto ? NOMBRE_GRUPO[abierto] : "Cargando"}</h2>
      <p role="status" className={aviso ? "border-b border-[var(--e-borde)] px-3 py-2 text-sm text-[var(--e-texto)]" : "sr-only"}>
        {aviso}
      </p>
      <div
        ref={caja}
        tabIndex={-1}
        onScroll={alDesplazar}
        onClickCapture={(e) => {
          const fila = (e.target as Element).closest<HTMLElement>("[data-fila]")?.dataset.fila;
          if (fila) alAbrir(fila);
        }}
        // `scroll-pt`: lo que toma el foco no queda debajo del título pegado. El resto de abajo, en el celular, es
        // para que la última fila se pueda correr de atrás de Jarvis, que flota en esa esquina.
        className="min-h-0 flex-1 scroll-pt-14 overflow-y-auto overscroll-contain focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)] max-md:pb-16"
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
          origen={origen}
          ahoraMs={ahoraMs}
          alResolver={alResolver}
        />
        {/* En el celular el pie va después de la última fila: fijo se comía una. */}
        <PieDeLista datos={pie} alPasar={pasarPagina} className="flex md:hidden" />
      </div>
      <PieDeLista datos={pie} alPasar={pasarPagina} className="hidden border-t md:flex" />
    </div>
  );
}
