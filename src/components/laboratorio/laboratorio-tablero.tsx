"use client";

import Link from "next/link";
import { useEffect, useId, useState } from "react";
import { SLUGS_PERFIL, type SlugPerfil } from "@/lib/marca";
import { NOMBRE_RUBRO } from "@/lib/premium/rubros";
import { enlaceBotIa } from "@/lib/agentes/rubro";
import { cifrasDelBot, sumarVersiones, type TasasBot } from "@/lib/laboratorio/vista-simple";
import { EJEMPLOS_POR_RUBRO, enlaceMejorarRol, revisarRol } from "@/lib/laboratorio/calidad-rol";
import { fechaAR } from "@/lib/fecha-ar";

/**
 * Parte de arriba del Laboratorio (22/11): tablero por perfil, «probar en un toque» y checklist de calidad
 * de un rol con «Mejorar este rol» (abre Jarvis con el pedido escrito; Jarvis siempre pide confirmación).
 * Todo es lectura: no envía nada a prospectos ni cambia roles.
 */

interface PerfilStats { rubro: SlugPerfil; v1: TasasBot; v2: TasasBot; asignacion: { version: number; comparar_con: number | null } | null }
export interface RolTablero { id: string; rubro: SlugPerfil | null; nombre: string; objetivo: string; tono: string; instrucciones: string; usos?: number }

const COLOR: Record<SlugPerfil, string> = { juridico: "violeta", coberturas_medicas: "agua", agencia_0km: "amarillo", marketing: "rosa-claro" };

async function leer<T>(url: string): Promise<T> {
  const r = await fetch(url, { cache: "no-store" });
  if (!r.ok) throw new Error("no disponible");
  return (await r.json()) as T;
}

function fechaCorta(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "—" : fechaAR(d, { day: "numeric", month: "short" });
}

interface ResumenBot {
  responde: { tipo: "biblioteca"; clave: string; version: number } | { tipo: "base"; encendido: boolean };
  roles: { total: number; enUso: number } | null;
  pedidosAbiertos: number;
  semanal: { semana: string; estado: string } | null;
  ultimoCambio: string | null;
}

const ESTADO_SEMANAL: Record<string, string> = { corriendo: "corriendo", sin_casos: "sin charlas", sin_cambios: "sin fallas", propuesta: "propuesta para aprobar", aprobada: "aprobada", descartada: "descartada", error: "no corrió" };


/**
 * 05/12 · Tablero del Laboratorio general: una tarjeta por perfil con cifras reales (charlas de la
 * semana de las dos versiones sumadas, quién responde, roles en uso, pedidos abiertos, revisión
 * semanal y último cambio). Cada tarjeta lleva al Laboratorio de su perfil, dentro de Bot IA.
 * Antes decía «Bot activo: Versión N», que era la versión del conocimiento y confundía.
 */
export function TableroPerfiles({ nombres }: { nombres: Record<string, string>; roles?: RolTablero[]; cargandoRoles?: boolean }) {
  const idT = useId();
  const [semana, setSemana] = useState<PerfilStats[] | null | "error">(null);
  const [resumen, setResumen] = useState<Record<string, ResumenBot | null>>({});

  useEffect(() => {
    let vivo = true;
    leer<{ perfiles: PerfilStats[] }>("/api/perfiles/conocimiento?dias=7")
      .then((j) => vivo && setSemana(j.perfiles ?? []))
      .catch(() => vivo && setSemana("error"));
    for (const p of SLUGS_PERFIL) {
      leer<ResumenBot>(`/api/agentes/resumen?perfil=${p}`)
        .then((j) => vivo && setResumen((u) => ({ ...u, [p]: j })))
        .catch(() => vivo && setResumen((u) => ({ ...u, [p]: null })));
    }
    return () => { vivo = false; };
  }, []);

  return (
    <section aria-labelledby={idT} className="space-y-3">
      <h2 id={idT} className="text-lg font-semibold">Los bots de cada perfil</h2>
      <p className="lab-t2 text-sm">Cifras reales de los últimos 7 días. Tocá un perfil para entrar a su laboratorio: cada uno ve y cambia solo lo suyo.</p>
      <div className="lab-tablero">
        {SLUGS_PERFIL.map((p) => {
          const nombre = nombres[p] ?? NOMBRE_RUBRO[p];
          const s = Array.isArray(semana) ? semana.find((x) => x.rubro === p) : null;
          const c = s ? cifrasDelBot(sumarVersiones(s.v1, s.v2)) : null;
          const r = resumen[p];
          const responde = !r ? "—" : r.responde.tipo === "biblioteca" ? `Biblioteca v${r.responde.version}` : r.responde.encendido ? "Configuración de base" : "Apagado";
          return (
            <article key={p} className={`vv-celda vv-celda--${COLOR[p]}`} aria-label={`Bot de ${nombre}`}>
              <span className="vv-celda__etiqueta">{nombre}</span>
              <div className="vv-celda__cuerpo">
                <span className="vv-num vv-num--m">{c ? c.atendidas : "—"}</span>
                <p className="vv-celda__texto">charlas atendidas esta semana</p>
                {r === null ? <p role="alert" className="lab-t2 text-sm">No pudimos leer este bot ahora: las cifras de abajo muestran «—».</p> : null}
                <dl className="lab-tablero-datos">
                  <div><dt>Responde</dt><dd>{responde}</dd></div>
                  <div><dt>Pasaron a una persona</dt><dd>{c && c.atendidas > 0 ? `${c.tasaDerivados} %` : "—"}</dd></div>
                  <div><dt>Roles en uso</dt><dd>{r?.roles ? `${r.roles.enUso} de ${r.roles.total}` : "—"}</dd></div>
                  <div><dt>Pedidos de mejora</dt><dd>{r ? r.pedidosAbiertos : "—"}</dd></div>
                  <div><dt>Revisión semanal</dt><dd>{r?.semanal ? ESTADO_SEMANAL[r.semanal.estado] ?? r.semanal.estado : "—"}</dd></div>
                  <div><dt>Último cambio</dt><dd>{fechaCorta(r?.ultimoCambio ?? null)}</dd></div>
                </dl>
                <Link href={enlaceBotIa(p, "laboratorio")} prefetch={false} className="lab-tablero-enlace">Entrar al laboratorio de {nombre} <span aria-hidden="true">→</span></Link>
              </div>
            </article>
          );
        })}
      </div>
      {semana === "error" && <p className="lab-t2 text-sm">No pudimos leer las cifras de la semana ahora; mostramos «—».</p>}
    </section>
  );
}

export function PruebaEnUnToque({ perfil, nombre, alProbar }: { perfil: SlugPerfil; nombre: string; alProbar: (texto: string) => void }) {
  const idT = useId();
  return (
    <section aria-labelledby={idT} className="lab-tarjeta lab-entra">
      <h2 id={idT} className="text-lg font-semibold">Probar en un toque · {nombre}</h2>
      <p className="lab-t2 mt-1 max-w-2xl text-sm">Tocá un mensaje de ejemplo y se carga en el simulador de más abajo. Es una prueba: no se envía nada a nadie.</p>
      <div className="lab-chips mt-3">
        {EJEMPLOS_POR_RUBRO[perfil].map((t) => (
          <button key={t} type="button" className="lab-chip" onClick={() => alProbar(t)}>{t}</button>
        ))}
      </div>
    </section>
  );
}

export function CalidadDelRol({ perfil, nombre, roles }: { perfil: SlugPerfil; nombre: string; roles: RolTablero[] }) {
  const idT = useId();
  const idS = useId();
  const [rolId, setRolId] = useState("");
  const [textoBase, setTextoBase] = useState<string | null>(null);
  // 20/12: si la base no se pudo leer, la revisión puede dar como faltante algo que la base sí dice: se avisa en vez de mostrarla.
  const [falloBase, setFalloBase] = useState(false);
  // 05/12: lo que ya dice la base del bot del perfil cuenta como cubierto; un rol en uso no se marca incompleto.
  useEffect(() => {
    let vivo = true;
    leer<{ bots: { instrucciones: string }[] }>(`/api/perfiles/laboratorio?vista=bots&perfil=${perfil}`)
      .then((j) => vivo && (setTextoBase((j.bots ?? []).map((b) => b.instrucciones).join("\n")), setFalloBase(false)))
      .catch(() => vivo && (setTextoBase(null), setFalloBase(true)));
    return () => { vivo = false; };
  }, [perfil]);
  const rol = roles.find((r) => r.id === rolId) ?? roles[0] ?? null;
  const rev = rol ? revisarRol(rol, { textoBase, usos: rol.usos ?? 0 }) : null;
  return (
    <section aria-labelledby={idT} className="lab-tarjeta lab-entra">
      {/* 4/12 · auditoría: esta revisión lee solo el texto del rol. Marcaba como «incompletos» roles en uso cuyo saludo y límites están en la base general y la ficha. */}
      <h2 id={idT} className="text-lg font-semibold">Qué dice el texto del rol · {nombre}</h2>
      {!rol || !rev ? (
        <p className="lab-sub mt-3 text-sm">Todavía no hay roles para {nombre}. Cuando crees uno, acá vas a ver qué le falta.</p>
      ) : falloBase ? (
        <p role="alert" className="lab-msg lab-msg-error mt-3">No pudimos leer la base del bot de {nombre}: esta revisión puede estar incompleta, así que no la mostramos. Recargá la página para reintentar.</p>
      ) : (
        <>
          <div className="mt-3 max-w-md">
            <label htmlFor={idS} className="lab-etiqueta">Rol a revisar</label>
            <select id={idS} className="lab-select" value={rol.id} onChange={(e) => setRolId(e.target.value)}>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.nombre}</option>)}
            </select>
          </div>
          <p className="lab-t2 mt-3 text-sm" role="status">
            {rev.cumplidos} de {rev.total} puntos cubiertos entre el rol y la base del bot.
            {rev.enUso ? ` Este rol está en uso (${rol.usos} ${rol.usos === 1 ? "lugar" : "lugares"}): lo que falta va como sugerencia, no está incompleto.` : ""}
            {" "}Lo que no figure puede estar en la ficha del negocio, que esta revisión no lee: no quiere decir que el bot no lo haga.
          </p>
          <ul className="lab-lista mt-2">
            {rev.items.map((i) => (
              <li key={i.clave} className="lab-sub text-sm">
                <strong>{i.donde === "rol" ? "Lo dice el rol" : i.donde === "base" ? "Lo cubre la base del bot" : rev.enUso ? "Sugerencia" : "No lo dice el rol"} · {i.titulo}</strong>
                {!i.ok && <span className="lab-t2 block">{i.falta}</span>}
              </li>
            ))}
          </ul>
          <div className="lab-acciones mt-3">
            <Link href={enlaceMejorarRol(nombre, rol)} prefetch={false} className="lab-boton">Mejorar este rol con Jarvis</Link>
          </div>
          <p className="lab-ayuda">Se abre Jarvis con el pedido escrito. Propone; no cambia nada sin que lo confirmes.</p>
        </>
      )}
    </section>
  );
}
