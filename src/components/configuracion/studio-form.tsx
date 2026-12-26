"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useState } from "react";
import { useRouter } from "next/navigation";

/** 25/12: sin respuesta no se sabe si se guardó, y repetirlo puede duplicar el estudio. */
const SIN_CONFIRMAR = "No se pudo confirmar si se guardó. Fijate en la lista antes de repetirlo.";

export function StudioForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState<"civil" | "penal">("civil");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/studios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, area, contact_phone: phone, contact_email: email }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setError(data.error ?? SIN_CONFIRMAR);
        return;
      }
      setOpen(false);
      setName("");
      setPhone("");
      setEmail("");
      router.refresh();
    } catch {
      setError(SIN_CONFIRMAR);
    } finally {
      setLoading(false);
    }
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={clasesBoton("secundario", "sm")}>
        + Agregar estudio
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-lg border border-[var(--e-borde)] p-3">
      <label className="block text-sm font-medium text-[var(--e-texto-2)]">
        Nombre del estudio
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
        />
      </label>
      <label className="block text-sm font-medium text-[var(--e-texto-2)]">
        Área
        <select
          value={area}
          onChange={(e) => setArea(e.target.value as "civil" | "penal")}
          className="mt-1 w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
        >
          {/* 10/12 (orden 18): Penal no se archiva; se puede cargar un estudio en cualquiera de las dos áreas. */}
          <option value="civil">Civil</option>
          <option value="penal">Penal</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-[var(--e-texto-2)]">
        Teléfono de contacto
        <input
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-1 w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
        />
      </label>
      <label className="block text-sm font-medium text-[var(--e-texto-2)]">
        Email de contacto
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-[var(--e-control)] px-3 py-2 text-sm focus-gold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--e-foco)]"
        />
      </label>
      {error && <p role="alert" className="text-sm font-medium text-[var(--e-error)]">{error}</p>}
      <div className="flex gap-2">
        <button
          type="submit"
          disabled={loading}
          aria-busy={loading} className={clasesBoton("secundario", "sm")}
        >
          Guardar
        </button>
        <button type="button" onClick={() => setOpen(false)} className={clasesBoton("fantasma", "sm")}>
          Cancelar
        </button>
      </div>
    </form>
  );
}
