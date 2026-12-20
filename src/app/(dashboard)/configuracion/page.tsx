import { ProfileSettingsSection } from "@/components/perfiles/profile-settings-section";
import { TemplatesSection } from "@/components/plantillas/templates-section";
import { createClient } from "@/lib/supabase/server";
import { AreaBadge } from "@/components/ui/badge";
import { StudioForm } from "@/components/configuracion/studio-form";
import { AvailabilityEditor } from "@/components/agenda/availability-editor";
import Link from "next/link";
import { SeccionAjustes } from "@/components/configuracion/seccion-ajustes";
import { GrupoAjustes } from "@/components/configuracion/grupo-ajustes";
import { NavegacionAjustes, type GrupoNav } from "@/components/configuracion/navegacion-ajustes";
import { BriefMarca } from "@/components/contenido/contenido-etapa3";
import { HorarioAtencion } from "@/components/configuracion/horario-atencion";
import { DESCRIPCION_CANALES, EtiquetaEstadoCanal } from "@/components/configuracion/estado-canal";
import { resumenDeCanales } from "@/lib/canales-estado";
import { conEstadoComprobado } from "@/lib/canales-estado-servidor";
import { GruposAjustesGenerales, SeccionCalendarioGeneral, leerAjustesGenerales } from "@/components/configuracion/ajustes-generales";
import { GrupoAudios, grupoNavAudios, leerAudiosDePerfil } from "@/components/configuracion/grupo-audios";
import { enlaceBotIa } from "@/lib/agentes/rubro"; // Esta Configuración es la de Jurídico: los otros perfiles tienen la suya en /panel/<rubro>/configuracion.

export const dynamic = "force-dynamic";

export default async function ConfiguracionPage() {
  const supabase = createClient();

  // Filtrado a civil/penal en canales y estudios: sin esto, el canal de
  // WhatsApp de los rubros nuevos (Agencia 0KM, etc.) aparecía mezclado
  // acá — cada rubro ahora tiene su propia Configuración en su panel
  // dedicado (/panel/<rubro>/configuracion). Notificaciones y números
  // adicionales siguen siendo globales (no tienen columna de área), así
  // que se quedan acá sin cambios.
  const [{ data: canalesBase, error: errorCanales }, { data: studios, error: errorEstudios }, generales, audios] = await Promise.all([
    supabase.from("channels").select("*").in("area", ["civil", "penal"]).order("area").order("type"),
    supabase.from("studios").select("*").in("area", ["civil", "penal"]).order("area"),
    leerAjustesGenerales(),
    leerAudiosDePerfil("juridico"),
  ]);
  const { calendar } = generales;
  // 10/12 (orden 18): Penal no se archiva; sus horarios se ven y se editan como los de Civil.
  const [{ data: civilRules }, { data: penalRules }] = await Promise.all([
    supabase.from("availability_rules").select("*").eq("area", "civil").eq("active", true).order("weekday"),
    supabase.from("availability_rules").select("*").eq("area", "penal").eq("active", true).order("weekday"),
  ]);

  // 4/12 · auditoría: «Conectado» solo cuando hay una línea activa y Meta la confirma (antes alcanzaba con tener credenciales).
  const channels = await conEstadoComprobado(canalesBase);
  const resumenCanales = resumenDeCanales(channels.map((c) => c.estado));
  const grupos: GrupoNav[] = [
    { id: "marca", titulo: "Perfil y marca", resumen: "Nombre, logo, colores, líneas y estudios" },
    { id: "canales", titulo: "Canales, líneas y plantillas", resumen: resumenCanales },
    { id: "agenda", titulo: "Agenda, disponibilidad, horarios y excepciones", resumen: `${calendar.upcoming?.length ?? 0} excepciones próximas` },
    grupoNavAudios(audios),
    { id: "agentes", titulo: "Agentes, versiones, modelos y evaluaciones", resumen: "En Agentes IA y Comparación de agentes" },
    ...generales.grupos,
  ];
  const resumenDe = (id: string) => grupos.find((g) => g.id === id)?.resumen;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1>Configuración</h1>
        <p className="mt-1 text-sm text-[var(--e-texto-2)]">Tocá un grupo para abrirlo. Cada sección se guarda sola.</p>
      </div>

      <NavegacionAjustes grupos={grupos} />

      <div className="grupos-ajustes">

      <GrupoAjustes id="marca" titulo="Perfil y marca" resumen={resumenDe("marca")}>
        <SeccionAjustes id="marca-perfil" titulo="Marca del perfil" alcance="perfil" nivel="simple" palabras="logo colores nombre identidad">
          <BriefMarca perfil="juridico" soloMarca />
        </SeccionAjustes>
        <SeccionAjustes id="perfil" titulo="Perfil, nombres y líneas" alcance="perfil" palabras="nombre foto líneas whatsapp">
          <ProfileSettingsSection slug="juridico" />
        </SeccionAjustes>
        <SeccionAjustes id="estudios" titulo="Estudios jurídicos" alcance="perfil" palabras="derivación estudio abogado">
          <ul className="divide-y divide-[var(--e-borde)]">
            {(studios ?? []).map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <AreaBadge area={s.area} />
                  <span className="text-[var(--e-texto)] [overflow-wrap:anywhere]">{s.name}</span>
                </div>
                <span className="text-sm text-[var(--e-texto-2)]">{s.contact_phone}</span>
              </li>
            ))}
            {errorEstudios ? (
              <li role="alert" className="py-2 text-sm text-[var(--e-error)]">No pudimos leer los estudios. Recargá la página para reintentar; no significa que no haya.</li>
            ) : (studios ?? []).length === 0 ? (
              <li className="py-2 text-sm text-[var(--e-texto-2)]">Sin estudios cargados.</li>
            ) : null}
          </ul>
          <StudioForm />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="canales" titulo="Canales, líneas y plantillas" resumen={resumenDe("canales")} soloAvanzado>
        <SeccionAjustes
          id="canales"
          titulo="Canales"
          alcance="perfil"
          palabras="whatsapp instagram facebook conexión"
          descripcion={DESCRIPCION_CANALES}
        >
          {errorCanales ? <p role="alert" className="mb-2 text-sm text-[var(--e-error)]">No pudimos leer los canales. Recargá la página para reintentar; la lista de abajo puede estar incompleta.</p> : null}
          <ul className="divide-y divide-[var(--e-borde)]">
            {(channels ?? []).map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <div className="flex min-w-0 items-center gap-2">
                  <AreaBadge area={c.area} />
                  <span className="text-[var(--e-texto)] [overflow-wrap:anywhere]">{c.label}</span>
                </div>
                <EtiquetaEstadoCanal estado={c.estado} />
              </li>
            ))}
          </ul>
        </SeccionAjustes>
        <SeccionAjustes id="plantillas" titulo="Plantillas de WhatsApp" alcance="perfil" palabras="meta mensajes aprobadas">
          <TemplatesSection slug="juridico" />
        </SeccionAjustes>
      </GrupoAjustes>

      <GrupoAjustes id="agenda" titulo="Agenda, disponibilidad, horarios y excepciones" resumen={resumenDe("agenda")}>
        <SeccionAjustes id="horario-atencion" titulo="Horario de atención" alcance="general" palabras="24 horas fuera de horario asesor 8 21 noche domingo">
          <HorarioAtencion />
        </SeccionAjustes>
        <SeccionAjustes id="disponibilidad" titulo="Disponibilidad para citas" alcance="perfil" nivel="simple" palabras="horarios turnos días">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <AvailabilityEditor area="civil" initialRules={civilRules ?? []} />
            <AvailabilityEditor area="penal" initialRules={penalRules ?? []} />
          </div>
        </SeccionAjustes>
        <SeccionCalendarioGeneral d={generales} />
      </GrupoAjustes>

      <GrupoAudios perfil="juridico" encendido={audios} />

      <GrupoAjustes id="agentes" titulo="Agentes, versiones, modelos y evaluaciones" resumen={resumenDe("agentes")} soloAvanzado>
        <SeccionAjustes id="agentes-config" titulo="Dónde se configuran los agentes" alcance="perfil" palabras="modelo versión prompt evaluación entrenamiento">
          <p className="text-sm text-[var(--e-texto-2)]">
            La configuración de cada agente (versión, modelo, parámetros y biblioteca) está en{" "}
            <Link href={enlaceBotIa("juridico")} className="font-medium underline">Bot IA</Link> de cada perfil; comparar dos versiones, en su pestaña{" "}
            <Link href={enlaceBotIa("juridico", "comparar")} className="font-medium underline">Comparar</Link>. Cambiarlos no se hace desde acá.
          </p>
        </SeccionAjustes>
      </GrupoAjustes>

      <GruposAjustesGenerales d={generales} hrefRetenidos="/salud?perfil=juridico#fallas" />
      </div>
    </div>
  );
}
