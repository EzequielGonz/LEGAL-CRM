import Link from "next/link";
import { ProfileSettingsSection } from "@/components/perfiles/profile-settings-section";
import { TemplatesSection } from "@/components/plantillas/templates-section";
import { createClient } from "@/lib/supabase/server";
import { AreaBadge } from "@/components/ui/badge";
import { SeccionAjustes } from "@/components/configuracion/seccion-ajustes";
import { GrupoAjustes } from "@/components/configuracion/grupo-ajustes";
import { NavegacionAjustes, type GrupoNav } from "@/components/configuracion/navegacion-ajustes";
import { BriefMarca } from "@/components/contenido/contenido-etapa3";
import type { SlugPerfil } from "@/lib/marca";
import { HorarioAtencion } from "@/components/configuracion/horario-atencion";
import { DESCRIPCION_CANALES, EtiquetaEstadoCanal } from "@/components/configuracion/estado-canal";
import { resumenDeCanales } from "@/lib/canales-estado";
import { conEstadoComprobado } from "@/lib/canales-estado-servidor";
import { GruposAjustesGenerales, SeccionCalendarioGeneral, leerAjustesGenerales } from "@/components/configuracion/ajustes-generales";
import { GrupoAudios, grupoNavAudios, leerAudiosDePerfil } from "@/components/configuracion/grupo-audios";

/**
 * Configuración de Coberturas médicas, Autos 0 km y Marketing (rediseño
 * 17/10, bloque 3): los mismos grupos y el mismo comportamiento que
 * Jurídico. Primero los ajustes de este perfil; al final, los generales
 * (pausa, horario de contacto, avisos, acceso, sistema), que valen para los
 * cuatro perfiles y desde el 13/11 se editan acá mismo, sin salir del perfil.
 */
export async function ConfiguracionPerfil({ slug }: { slug: Exclude<SlugPerfil, "juridico"> }) {
  const supabase = createClient();
  const [{ data: canalesBase }, generales, audios] = await Promise.all([supabase.from("channels").select("*").eq("area", slug).order("type"), leerAjustesGenerales(), leerAudiosDePerfil(slug)]);
  // 4/12 · auditoría: «Conectado» solo cuando hay una línea activa y Meta la confirma (antes alcanzaba con tener credenciales).
  const channels = await conEstadoComprobado(canalesBase);
  const resumenCanales = resumenDeCanales(channels.map((c) => c.estado));
  const grupos: GrupoNav[] = [
    { id: "marca", titulo: "Perfil y marca", resumen: "Nombre, logo, colores y líneas" },
    { id: "canales", titulo: "Canales, líneas y plantillas", resumen: resumenCanales },
    { id: "agenda", titulo: "Agenda y horario de atención", resumen: "Respuesta 24 h · asesores de lunes a sábado de 8 a 21" },
    grupoNavAudios(audios),
    { id: "agentes", titulo: "Bot de este perfil", resumen: "En Bot IA" },
    ...generales.grupos,
  ];
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1>Configuración</h1>
        <p className="mt-1 text-sm text-[var(--e-texto-2)]">Tocá un grupo para abrirlo. Primero, los ajustes de este perfil; al final, los que valen para los cuatro.</p>
      </div>

      <NavegacionAjustes grupos={grupos} />

      <div className="grupos-ajustes">

      <GrupoAjustes id="marca" titulo="Perfil y marca" resumen={grupos[0].resumen}>
        <SeccionAjustes id="marca-perfil" titulo="Marca del perfil" alcance="perfil" nivel="simple" palabras="logo colores nombre identidad">
          <BriefMarca perfil={slug} soloMarca />
        </SeccionAjustes>
        <SeccionAjustes id="perfil" titulo="Perfil, nombres y líneas de Meta" alcance="perfil" palabras="nombre foto líneas whatsapp meta">
          <ProfileSettingsSection slug={slug} />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="canales" titulo="Canales, líneas y plantillas" resumen={grupos[1].resumen} soloAvanzado>
        <SeccionAjustes
          id="canales"
          titulo="Canales"
          alcance="perfil"
          palabras="whatsapp conexión"
          descripcion={DESCRIPCION_CANALES}
        >
          <ul className="divide-y divide-[var(--e-borde)]">
            {(channels ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <AreaBadge area={c.area} />
                  <span className="text-[var(--e-texto)] [overflow-wrap:anywhere]">{c.label}</span>
                  {c.phone_number && <span className="text-sm text-[var(--e-texto-2)]">({c.phone_number})</span>}
                </div>
                <EtiquetaEstadoCanal estado={c.estado} />
              </li>
            ))}
            {(channels ?? []).length === 0 && <li className="py-2 text-sm text-[var(--e-texto-2)]">Sin canales cargados.</li>}
          </ul>
        </SeccionAjustes>
        <SeccionAjustes id="plantillas" titulo="Plantillas de WhatsApp" alcance="perfil" palabras="meta mensajes aprobadas">
          <TemplatesSection slug={slug} />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="agenda" titulo="Agenda y horario de atención" resumen={grupos[2].resumen}>
        <SeccionAjustes id="horario-atencion" titulo="Horario de atención" alcance="general" palabras="24 horas fuera de horario asesor 8 21 noche domingo">
          <HorarioAtencion />
        </SeccionAjustes>
        <SeccionAjustes id="agenda-enlaces" titulo="Citas y disponibilidad" alcance="perfil" palabras="citas turnos horarios feriados excepciones">
          <p className="text-sm text-[var(--e-texto-2)]">
            Las citas de este perfil están en <Link prefetch={false} href={`/panel/${slug}/agenda`} className="font-medium underline">Contactos › Citas</Link>. Los feriados y excepciones del horario valen para los cuatro perfiles y se cargan acá abajo.
          </p>
        </SeccionAjustes>
        <SeccionCalendarioGeneral d={generales} />
      </GrupoAjustes>

      <GrupoAudios perfil={slug} encendido={audios} />

      <GrupoAjustes id="agentes" titulo="Bot de este perfil" resumen="En Bot IA" soloAvanzado>
        <SeccionAjustes id="agentes-config" titulo="Dónde se configura el bot" alcance="perfil" palabras="modelo versión prompt evaluación entrenamiento agente">
          <p className="text-sm text-[var(--e-texto-2)]">
            La configuración del bot de este perfil está en <Link prefetch={false} href={`/panel/${slug}/agentes`} className="font-medium underline">Bot IA</Link>. No se cambia desde acá.
          </p>
        </SeccionAjustes>
      </GrupoAjustes>

      <p className="col-span-full rounded-xl border border-[var(--e-borde)] bg-[var(--e-superficie-2)] px-4 py-3 text-sm text-[var(--e-texto-2)]">
        Los grupos que siguen valen para <strong>los cuatro perfiles</strong>: lo que cambies acá cambia en todos.
      </p>
      <GruposAjustesGenerales d={generales} hrefRetenidos={`/salud?perfil=${slug}#fallas`} />
      </div>
    </div>
  );
}
