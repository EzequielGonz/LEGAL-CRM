import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { AdminPhoneForm } from "@/components/configuracion/admin-phone-form";
import { NotificationPhonesForm } from "@/components/configuracion/notification-phones-form";
import { AccessSettings } from "@/components/configuracion/access-settings";
import { PauseControl } from "@/components/configuracion/pause-control";
import { PushSettingsSection } from "@/components/configuracion/push-settings-section";
import { CalendarSettings } from "@/components/configuracion/calendar-settings";
import { TareasServidorControl } from "@/components/configuracion/tareas-servidor-control";
import { Conexiones } from "@/components/configuracion/conexiones";
import { SeccionAjustes } from "@/components/configuracion/seccion-ajustes";
import { GrupoAjustes } from "@/components/configuracion/grupo-ajustes";
import type { GrupoNav } from "@/components/configuracion/navegacion-ajustes";
import { getAutomationPause } from "@/lib/automation-pause";
import { getTareasServidor } from "@/lib/tareas-servidor";
import { listCalendarExceptions } from "@/lib/contacto/calendario";
import { cantidad } from "@/lib/textos/pantalla";
import { resumenAcceso, resumenSistema, textoRetenidos } from "@/lib/ajustes/resumenes";
import { FILTRO_POSIBLE_CLIENTE, filtroRetenidosDelPerfil } from "@/lib/definiciones/retenidos";
import type { SlugPerfil } from "@/lib/marca";

/**
 * Ajustes que valen para los cuatro perfiles (13/11 · cada rubro separado).
 * Antes vivían solo en la Configuración de Jurídico y, desde otro perfil, el
 * enlace sacaba a la persona de su panel. Ahora cada perfil los muestra en su
 * propia pantalla de Ajustes, debajo de los suyos y con el rótulo «General».
 * 25/12: con `slug`, los mensajes retenidos son los de ese perfil, los mismos que se abren al tocar «Revisarlos».
 */
export async function leerAjustesGenerales(slug: SlugPerfil | null = null) {
  const supabase = createClient();
  const contarRetenidos = () => {
    const q = supabase.from("webhook_quarantine").select("id", { count: "exact", head: true }).is("reviewed_at", null).or(FILTRO_POSIBLE_CLIENTE);
    if (!slug) return q;
    const f = filtroRetenidosDelPerfil(slug);
    return f.tipo === "eq" ? q.eq("rubro_id", f.valor) : q.or(f.valor);
  };
  const [{ data: adminProfile }, { data: notificationPhones }, { data: pinRow, error: errorPin }, { data: accessEvents }, { count: retenidos, error: errorRetenidos }, pause, calendar, tareas] = await Promise.all([
    // Con el PIN general ya no hay usuario logueado: se muestra el teléfono del perfil de administrador que ya existía.
    supabase.from("admin_profiles").select("phone").order("created_at", { ascending: true }).limit(1).maybeSingle(),
    supabase.from("notification_phones").select("*").is("archived_at", null).order("created_at", { ascending: true }),
    supabase.from("access_pin").select("source, updated_at").eq("id", true).maybeSingle(),
    supabase.from("access_events").select("id, at, kind, device").order("at", { ascending: false }).limit(15),
    contarRetenidos(),
    getAutomationPause(),
    listCalendarExceptions(),
    getTareasServidor(),
  ]);
  const adminPhone: string | null = adminProfile?.phone ?? null;
  const pausaActiva = pause.aiRepliesPaused || pause.outboundPaused;
  const grupos: GrupoNav[] = [
    { id: "automatizaciones", titulo: "Automatizaciones y pausas", resumen: pausaActiva ? "Pausa general activa" : "Pausa general levantada" },
    { id: "notificaciones", titulo: "Notificaciones y dispositivos", resumen: `${(notificationPhones ?? []).length + (adminPhone ? 1 : 0)} números de aviso` },
    { id: "acceso", titulo: "Acceso, PIN y sesiones", resumen: resumenAcceso(pinRow?.source, !!errorPin) },
    { id: "sistema", titulo: "Sistema, tareas e integraciones", resumen: resumenSistema(retenidos, !!errorRetenidos) },
  ];
  return { slug, adminPhone, notificationPhones: notificationPhones ?? [], pinRow, accessEvents: accessEvents ?? [], retenidos: errorRetenidos ? null : (retenidos ?? 0), falloRetenidos: !!errorRetenidos, pause, calendar, tareas, grupos };
}

export type DatosAjustesGenerales = Awaited<ReturnType<typeof leerAjustesGenerales>>;

/** Sección del calendario general (feriados y excepciones): cada pantalla la ubica en su grupo de agenda. */
export function SeccionCalendarioGeneral({ d }: { d: DatosAjustesGenerales }) {
  return (
    <SeccionAjustes id="calendario" titulo="Horario de contacto y calendario" alcance="general" palabras="feriados excepciones horario 8 21">
      <CalendarSettings upcoming={d.calendar.upcoming} archived={d.calendar.archived} loadError={d.calendar.error} />
    </SeccionAjustes>
  );
}

export function GruposAjustesGenerales({ d, hrefRetenidos = "/salud#fallas" }: { d: DatosAjustesGenerales; hrefRetenidos?: string }) {
  const resumenDe = (id: string) => d.grupos.find((g) => g.id === id)?.resumen;
  return (
    <>
      <GrupoAjustes id="automatizaciones" titulo="Automatizaciones y pausas" resumen={resumenDe("automatizaciones")}>
        <SeccionAjustes id="pausa" titulo="Pausa general" alcance="general" nivel="simple" palabras="detener agentes envíos">
          <PauseControl
            aiPaused={d.pause.aiRepliesPaused}
            outboundPaused={d.pause.outboundPaused}
            since={d.pause.since}
            reason={d.pause.reason}
            configProblem={d.pause.configProblem ?? (d.pause.readError ? `No se pudo leer la pausa general (${d.pause.readError}): se asume todo en pausa.` : null)}
          />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="notificaciones" titulo="Notificaciones y dispositivos" resumen={resumenDe("notificaciones")}>
        <SeccionAjustes id="notificaciones" titulo="Teléfono principal de avisos" alcance="general" nivel="simple" palabras="whatsapp aviso administrador">
          <AdminPhoneForm initialPhone={d.adminPhone} />
        </SeccionAjustes>
        <SeccionAjustes
          id="numeros-adicionales"
          titulo="Números adicionales de notificación"
          alcance="general"
          palabras="avisos whatsapp"
          descripcion={
            <>
              Además del teléfono principal, estos números (no necesitan cuenta en el panel) reciben por WhatsApp el aviso de
              &quot;caso calificado&quot; y &quot;nuevo cliente agendado&quot;.
            </>
          }
        >
          <NotificationPhonesForm phones={d.notificationPhones} />
        </SeccionAjustes>
        <SeccionAjustes id="avisos" titulo="Avisos web en este dispositivo" alcance="general" palabras="push notificaciones navegador teléfono">
          <PushSettingsSection />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="acceso" titulo="Acceso, PIN y sesiones" resumen={resumenDe("acceso")} soloAvanzado>
        <SeccionAjustes id="acceso" titulo="Acceso" alcance="general" palabras="pin sesiones ingresos">
          <AccessSettings pinSource={d.pinRow?.source ?? null} pinUpdatedAt={d.pinRow?.updated_at ?? null} events={d.accessEvents as any} />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="sistema" titulo="Sistema, tareas e integraciones" resumen={resumenDe("sistema")} soloAvanzado>
        <SeccionAjustes
          id="tareas"
          titulo="Tareas del servidor"
          alcance="general"
          palabras="latido cron citas contenido"
          descripcion="El latido «campaigns-tick» corre cada minuto en Supabase; su estado se ve en Salud del sistema. Acá se encienden las tareas de citas y de contenido."
        >
          <TareasServidorControl citas={d.tareas.citas} contenido={d.tareas.contenido} configProblem={d.tareas.configProblem ?? null} />
        </SeccionAjustes>
        <SeccionAjustes id="conexiones" titulo="Conexiones" alcance="general" palabras="integraciones google calendar metricool search console">
          <Conexiones />
        </SeccionAjustes>
        <SeccionAjustes id="cuarentena" titulo="Mensajes retenidos por seguridad" alcance={d.slug ? "perfil" : "general"} palabras="meta webhooks firma cuarentena">
          {textoRetenidos(d.retenidos, d.falloRetenidos) === null && d.retenidos != null ? (
            <p className="text-sm text-[var(--e-texto)]">
              Hay {cantidad(d.retenidos, "evento")} de Meta {d.retenidos === 1 ? "retenido" : "retenidos"} sin revisar.{" "}
              <Link prefetch={false} href={d.slug ? `/incidencias?perfil=${d.slug}&vista=retenidos` : hrefRetenidos} className="tactil inline-flex items-center font-semibold underline">
                Revisarlos
              </Link>
            </p>
          ) : (
            <p role={d.falloRetenidos ? "alert" : undefined} className="text-sm text-[var(--e-texto-2)]">{textoRetenidos(d.retenidos, d.falloRetenidos)}</p>
          )}
        </SeccionAjustes>
      </GrupoAjustes>
    </>
  );
}
