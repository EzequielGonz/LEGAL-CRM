import { entroPor } from "@/lib/inbox/entro-por";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ultimosMensajes } from "@/lib/chat-mensajes";
import { ConversationThread } from "@/components/inbox/conversation-thread";
import { FichaSection } from "@/components/ficha/ficha-section";
import { armarDireccion, leerDireccion, leerPanel, sinPanel } from "@/lib/chats/direccion";
import { listaDeChats } from "@/lib/hoy/piden-persona";
import type { SlugPerfil } from "@/lib/marca";
import { fichaDe, perfilDeArea, volverSeguro } from "@/lib/navegacion";
import { esUuid } from "@/lib/rutas/comprobar";
import { EnlaceVolver } from "@/components/ui/enlaces-navegacion";

const VOLVER = "tactil mb-2 inline-flex items-center gap-1.5 px-4 text-sm font-medium text-[var(--e-texto-2)] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--e-foco)] max-md:mb-0";

/**
 * Conversación abierta al lado de la lista: la misma vista en los cuatro negocios (24/10; desde el 25/12, también
 * Jurídico). Si la conversación es de otro negocio, se abre en el suyo.
 */
export async function HiloChat({ id, slug, searchParams = {} }: { id: string; slug: SlugPerfil; searchParams?: Record<string, string | string[] | undefined> }) {
  if (!esUuid(id)) notFound();
  // 25/12: `panel` se usa una vez, acá: ni «Volver» ni la lista lo llevan a otro chat.
  const panel = leerPanel(searchParams);
  const origen = volverSeguro(searchParams.volver);
  const volver = origen && sinPanel(origen);
  const supabase = createClient();
  // 15/11: conversación y mensajes a la vez (antes, uno después del otro). Del contacto, solo lo que se
  // usa; de los mensajes, los últimos 300 con las columnas que dibuja el hilo (src/lib/chat-mensajes.ts).
  const [{ data: conversation, error }, messages, via] = await Promise.all([
    supabase.from("conversations").select("id, ai_enabled, channels(type), contacts(id, full_name, phone, email, area, status, source, qualification_data)").eq("id", id).maybeSingle(),
    ultimosMensajes(supabase, id),
    entroPor(id),
  ]);
  // Una lectura caída no es «no existe»: va a la pantalla de error, que deja reintentar.
  if (error) throw new Error("No se pudo cargar el chat. Volvé a intentar.");
  // contact_id es obligatorio en la base; si igual llegara vacío, no se arma la pantalla con datos que no existen.
  const contact = conversation?.contacts as any;
  if (!conversation || !contact) notFound();
  const duenio = perfilDeArea(contact.area);
  if (duenio !== slug) {
    // Los filtros son de la lista de este negocio: al otro pasan solo adónde volver y qué abrir.
    const extra = new URLSearchParams({ ...(volver ? { volver } : {}), ...(panel ? { panel } : {}) }).toString();
    redirect(`${listaDeChats(duenio)}/${id}${extra ? `?${extra}` : ""}`);
  }

  // La lista con su grupo, filtros, búsqueda y página.
  const lista = armarDireccion(leerDireccion(searchParams), listaDeChats(slug));

  return (
    <>
      {volver ? (
        <EnlaceVolver volver={volver} respaldo={lista} className={VOLVER} />
      ) : (
        // En teléfono la lista y la conversación van de a una: regreso a la lista con sus filtros.
        <EnlaceVolver volver={null} respaldo={lista} textoRespaldo="Volver a la lista" className={`${VOLVER} md:hidden`} />
      )}
      <ConversationThread
        conversationId={conversation.id}
        entroPor={via}
        canal={(conversation.channels as { type?: string } | null)?.type ?? null}
        aiEnabled={conversation.ai_enabled}
        contact={{
          id: contact.id,
          full_name: contact.full_name,
          phone: contact.phone,
          email: contact.email,
          area: contact.area,
          status: contact.status,
          source: contact.source,
          qualification_data: contact.qualification_data ?? {},
        }}
        initialMessages={messages}
        ficha={
          // 15/11: la ficha llega aparte; el hilo se muestra sin esperarla.
          <Suspense fallback={null}>
            <FichaSection contactId={contact.id} chatAbierto={conversation.id} compact fullHref={fichaDe(contact.id, contact.area)} panelInicial={panel === "derivar" ? panel : null} />
          </Suspense>
        }
      />
    </>
  );
}
