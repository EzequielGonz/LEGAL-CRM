"use client";

import Link from "next/link";
import { useState } from "react";
import { AccionesRecordatorio } from "@/components/recordatorios/acciones-recordatorio";

export interface RecordatorioDeHoy {
  id: string;
  texto: string;
  /** «Hoy 10:00», «Ayer 15:00» (ya armado en el servidor, sin diferencias de hora con el navegador). */
  cuando: string;
  vencido: boolean;
  nombre: string;
  fichaHref: string | null;
  chatHref: string | null;
}

/**
 * Recordatorios del día en «Hoy» (05/12, plan B2): uno por renglón, con «Hecho» y «Posponer» ahí mismo.
 * Lo hecho o pospuesto sale de la lista sin recargar la página.
 */
export function RecordatoriosHoy({ perfil, items }: { perfil: string; items: RecordatorioDeHoy[] }) {
  const [lista, setLista] = useState(items);
  const [aviso, setAviso] = useState<string | null>(null);
  return (
    <div>
      <p role="status" aria-live="polite" className={aviso ? "hy-aviso text-[13px] text-slate-800" : "sr-only"}>
        {aviso ?? ""}
      </p>
      {lista.length === 0 ? (
        <p className="hy-vacio">No quedan recordatorios para hoy.</p>
      ) : (
        <ul className="hy-decidir" aria-label="Recordatorios de hoy">
          {lista.map((r) => (
            <li key={r.id}>
              <span className="hy-quien">
                <strong>
                  {r.texto} · {r.nombre}
                </strong>
                <span>
                  {r.vencido ? "Venció " : ""}
                  {r.cuando}
                  {r.chatHref ? (
                    <>
                      {" · "}
                      <Link prefetch={false} href={r.chatHref} className="underline underline-offset-2">
                        Abrir chat
                      </Link>
                    </>
                  ) : r.fichaHref ? (
                    <>
                      {" · "}
                      <Link prefetch={false} href={r.fichaHref} className="underline underline-offset-2">
                        Ficha
                      </Link>
                    </>
                  ) : null}
                </span>
              </span>
              <AccionesRecordatorio
                id={r.id}
                perfil={perfil}
                texto={r.texto}
                alTerminar={(m) => {
                  setAviso(m);
                  setLista((l) => l.filter((x) => x.id !== r.id));
                }}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
