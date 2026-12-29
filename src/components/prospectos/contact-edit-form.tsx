"use client";

import { useState, useId } from "react";
import { useRouter } from "next/navigation";
import type { ConversationStatus } from "@/lib/supabase/database.types";
import { STATUS_LABEL } from "@/components/ui/badge";
import { mensajeDeError } from "@/lib/errores-ui";

export interface EditableContact {
  id: string;
  full_name: string | null;
  phone: string | null;
  email: string | null;
  dni_cuil: string | null;
  notes: string | null;
  status: ConversationStatus;
  assigned_studio_id: string | null;
}

/**
 * Ficha editable del prospecto (Fase 4 — CRM completo): permite corregir
 * datos de contacto, forzar manualmente el estado (ej. cerrarlo como
 * ganado/perdido si se resolvió por fuera del sistema) y derivarlo a un
 * estudio jurídico. Antes de esto la ficha era de solo lectura.
 */
export function ContactEditForm({
  contact,
  studios,
  hideStatus = false,
}: {
  contact: EditableContact;
  studios: { id: string; name: string }[];
  /** Etapa 1: el estado vive en la oportunidad (ficha); el estado anterior queda como histórico. */
  hideStatus?: boolean;
}) {
  const router = useRouter();
  // 15/11: cada etiqueta queda asociada a su campo.
  const idCampos = useId();
  const [fullName, setFullName] = useState(contact.full_name ?? "");
  const [phone, setPhone] = useState(contact.phone ?? "");
  const [email, setEmail] = useState(contact.email ?? "");
  const [dniCuil, setDniCuil] = useState(contact.dni_cuil ?? "");
  const [notes, setNotes] = useState(contact.notes ?? "");
  const [status, setStatus] = useState<ConversationStatus>(contact.status);
  const [studioId, setStudioId] = useState(contact.assigned_studio_id ?? "");
  const [saving, setSaving] = useState(false);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setSavedAt(null);
    setError(null);
    try {
      const res = await fetch(`/api/contacts/${contact.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          full_name: fullName,
          phone,
          email,
          dni_cuil: dniCuil,
          notes,
          ...(hideStatus ? {} : { status }),
          assigned_studio_id: studioId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "No se guardó nada. Probá de nuevo.");
        return;
      }
      // El teléfono queda como se guardó (formato de WhatsApp).
      if (data.contact) setPhone(data.contact.phone ?? "");
      setSavedAt(Date.now());
      router.refresh();
    } catch (e) {
      setError(mensajeDeError(e, "No se pudo confirmar si se guardó. Probá de nuevo."));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`${idCampos}-1`} className="mb-1 block text-xs font-medium text-slate-600">Nombre completo</label>
          <input id={`${idCampos}-1`}
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          />
        </div>
        <div>
          <label htmlFor={`${idCampos}-2`} className="mb-1 block text-xs font-medium text-slate-600">Teléfono</label>
          <input id={`${idCampos}-2`}
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          />
        </div>
        <div>
          <label htmlFor={`${idCampos}-3`} className="mb-1 block text-xs font-medium text-slate-600">Email</label>
          <input id={`${idCampos}-3`}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          />
        </div>
        <div>
          <label htmlFor={`${idCampos}-4`} className="mb-1 block text-xs font-medium text-slate-600">DNI/CUIL</label>
          <input id={`${idCampos}-4`}
            value={dniCuil}
            onChange={(e) => setDniCuil(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          />
        </div>
        {!hideStatus && (
        <div>
          <label htmlFor={`${idCampos}-5`} className="mb-1 block text-xs font-medium text-slate-600">Estado</label>
          <select id={`${idCampos}-5`}
            value={status}
            onChange={(e) => setStatus(e.target.value as ConversationStatus)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          >
            {Object.entries(STATUS_LABEL).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </div>
        )}
        <div>
          <label htmlFor={`${idCampos}-6`} className="mb-1 block text-xs font-medium text-slate-600">
            Derivar a estudio jurídico
          </label>
          <select id={`${idCampos}-6`}
            value={studioId}
            onChange={(e) => setStudioId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          >
            <option value="">Sin asignar</option>
            {studios.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label htmlFor={`${idCampos}-7`} className="mb-1 block text-xs font-medium text-slate-600">Notas internas</label>
        <textarea id={`${idCampos}-7`}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={4}
          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
          placeholder="Notas para el equipo (no las ve el prospecto)."
        />
      </div>

      <div className="flex items-center gap-3">
        <button type="button"
          onClick={save}
          disabled={saving}
          className="btn-gold"
        >
          {saving ? "Guardando..." : "Guardar cambios"}
        </button>
        {savedAt && <span role="status" className="text-xs text-green-600">Guardado ✓</span>}
        {error && <p role="alert" className="min-w-0 text-xs text-red-600">{error}</p>}
      </div>
    </div>
  );
}
