import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AreaBadge, PenalBadge, SourceBadge, StatusBadge } from "@/components/ui/badge";
import { datosLegibles, etiquetaPenal } from "@/lib/juridico/marca-penal-vista";
import { accionesDeCita, estadoCitaLegible } from "@/lib/agenda-vista";
import { ContactEditForm } from "@/components/prospectos/contact-edit-form";
import { ScheduleAppointmentForm } from "@/components/prospectos/schedule-appointment-form";
import { CancelAppointmentButton } from "@/components/prospectos/cancel-appointment-button";
import { FichaSection } from "@/components/ficha/ficha-section";
import { EnlaceDetalle, EnlaceVolver } from "@/components/ui/enlaces-navegacion";
import { volverSeguro } from "@/lib/navegacion";
import { fechaHoraAR } from "@/lib/fecha-ar";

export const dynamic = "force-dynamic";

export default async function ProspectoDetailPage(
  props: { params: Promise<{ id: string }>; searchParams?: Promise<{ volver?: string }> }
) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const volver = volverSeguro(searchParams?.volver);
  const supabase = createClient();

  const { data: contact } = await supabase
    .from("contacts")
    .select(
      "*, studios(name), conversations(id, channels(label)), appointments(*), imported_bases(name, source_label)"
    )
    .eq("id", params.id)
    .single();

  if (!contact) notFound();
  // 13/11 · cada rubro separado: una persona de otro perfil se abre en la ficha de su perfil.
  if (contact.area !== "civil" && contact.area !== "penal") {
    redirect(`/ficha/${contact.id}${volver ? `?volver=${encodeURIComponent(volver)}` : ""}`);
  }

  const { data: studios } = await supabase
    .from("studios")
    .select("id, name")
    .eq("area", contact.area)
    .eq("active", true)
    .order("name");

  const conversations = (contact.conversations as any[]) ?? [];
  const appointments = (contact.appointments as any[]) ?? [];

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4">
        <EnlaceVolver volver={volver} respaldo="/prospectos" textoRespaldo="Volver a prospectos" />
      </div>

      <div className="mb-6 flex items-start justify-between rounded-xl border border-slate-200 bg-white p-6">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            {contact.full_name ?? "Sin nombre"}
          </h1>
          <p className="text-sm text-slate-500">{contact.phone ?? "—"} · {contact.email ?? "—"}</p>
          {contact.dni_cuil && (
            <p className="text-xs text-slate-400">DNI/CUIL: {contact.dni_cuil}</p>
          )}
          {(contact as any).imported_bases && (
            <p className="text-xs text-slate-400">
              Base de origen: {(contact as any).imported_bases.name} ·{" "}
              {(contact as any).imported_bases.source_label}
            </p>
          )}
        </div>
        <div className="flex gap-2">
          <AreaBadge area={contact.area} />
          <PenalBadge etiqueta={etiquetaPenal(contact.qualification_data as Record<string, unknown> | null, contact.area)} />
          <SourceBadge source={contact.source} />
        </div>
      </div>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Ficha</h2>
        <FichaSection contactId={contact.id} />
        <p className="mt-3 text-xs text-slate-400">
          Estado anterior a la Etapa 1 (histórico): <StatusBadge status={contact.status} />
        </p>
      </div>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Datos del contacto</h2>
        <ContactEditForm
          hideStatus
          contact={{
            id: contact.id,
            full_name: contact.full_name,
            phone: contact.phone,
            email: contact.email,
            dni_cuil: contact.dni_cuil,
            notes: contact.notes,
            status: contact.status,
            assigned_studio_id: contact.assigned_studio_id,
          }}
          studios={studios ?? []}
        />
      </div>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Datos recopilados por la IA</h2>
        {Object.keys(contact.qualification_data ?? {}).length === 0 ? (
          <p className="text-sm text-slate-600">Sin datos recopilados todavía.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-4">
            {/* 10/12 (orden 18): en palabras («Rama: Penal», «Urgente: sí»), no las claves crudas. */}
            {datosLegibles(contact.qualification_data as Record<string, unknown>).map((d) => (
              <div key={d.clave}>
                <dt className="text-xs font-medium text-slate-600">{d.etiqueta}</dt>
                <dd className="text-sm text-slate-800 [overflow-wrap:anywhere]">{d.valor}</dd>
              </div>
            ))}
          </dl>
        )}
        {contact.meets_criteria !== null && (
          <p className="mt-4 text-sm">
            Cumple criterios comerciales:{" "}
            <span className={contact.meets_criteria ? "text-green-700" : "text-red-700"}>
              {contact.meets_criteria ? "Sí" : "No"}
            </span>
          </p>
        )}
        {contact.studios?.name && (
          <p className="mt-1 text-sm text-slate-600">Derivado a: {contact.studios.name}</p>
        )}
      </div>

      <div className="mb-6 rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Citas</h2>
        {appointments.length === 0 ? (
          <p className="mb-4 text-sm text-slate-400">Sin citas agendadas.</p>
        ) : (
          <ul className="mb-4 space-y-2">
            {appointments.map((a) => (
              <li key={a.id} className="flex items-center justify-between text-sm">
                <span>{fechaHoraAR(a.starts_at)}</span>
                <div className="flex items-center gap-3">
                  <span className="text-slate-600">{estadoCitaLegible(a.status)}</span>
                  {accionesDeCita(a).cancelar && <CancelAppointmentButton appointmentId={a.id} cuando={fechaHoraAR(a.starts_at)} />}
                </div>
              </li>
            ))}
          </ul>
        )}
        <ScheduleAppointmentForm contactId={contact.id} />
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <h2 className="mb-3 text-sm font-semibold text-slate-700">Conversaciones</h2>
        {conversations.length === 0 ? (
          <p className="text-sm text-slate-400">Sin conversaciones todavía.</p>
        ) : (
          <ul className="space-y-2">
            {conversations.map((c) => (
              <li key={c.id}>
                <EnlaceDetalle href={`/inbox/${c.id}`} className="tactil inline-flex items-center text-sm text-slate-800 underline">
                  Ver conversación · {c.channels?.label ?? "Canal"}
                </EnlaceDetalle>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
