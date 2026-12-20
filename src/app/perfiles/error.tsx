"use client";

import { useEffect } from "react";
import { Boton } from "@/components/premium";
import { LogoutButton } from "@/components/acceso/logout-button";
import { usePerfilRecordado } from "@/components/perfiles/perfil-recordado";

/** Si no se pueden leer los perfiles: qué pasó en una línea y cómo seguir, sin códigos técnicos. */
export default function ErrorPerfiles({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  // Sin perfil recordado, Hoy mandaría de vuelta a /perfiles (esta misma pantalla): ahí se ofrece cerrar sesión.
  const recordado = usePerfilRecordado();
  useEffect(() => {
    console.error("[perfiles] No se pudieron leer los perfiles:", error.digest ?? error.message);
  }, [error]);
  return (
    <div className="escena-oscura sala-perfil grid min-h-screen place-items-center px-4 py-8">
      <section role="alert" className="w-full max-w-md rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie)] p-6 text-[var(--e-texto)] [box-shadow:var(--e-sombra)]">
        <h1 className="text-lg font-semibold">No se pudieron cargar los perfiles</h1>
        <p className="mt-2 text-sm text-[var(--e-texto-2)]">No se perdió nada. Revisá la conexión y probá de nuevo.</p>
        <div className="mt-6 flex flex-wrap justify-end gap-2">
          {recordado ? <Boton href={`/hoy?perfil=${recordado}`}>Ir a Hoy</Boton> : <LogoutButton className="min-h-11 px-3" />}
          <Boton variante="primario" onClick={() => reset()}>Reintentar</Boton>
        </div>
      </section>
    </div>
  );
}
