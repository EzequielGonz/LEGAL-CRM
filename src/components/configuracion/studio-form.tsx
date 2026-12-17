"use client";

import { clasesBoton } from "@/components/premium/boton";
import { useState } from "react";
import { useRouter } from "next/navigation";

export function StudioForm() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [area, setArea] = useState<"civil" | "penal">("civil");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    await fetch("/api/studios", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, area, contact_phone: phone, contact_email: email }),
    });
    setLoading(false);
    setOpen(false);
    setName("");
    setPhone("");
    setEmail("");
    router.refresh();
  }

  if (!open) {
    return (
      <button type="button" onClick={() => setOpen(true)} className={clasesBoton("secundario", "sm")}>
        + Agregar estudio
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-3 space-y-2 rounded-lg border border-slate-200 p-3">
      <label className="block text-sm font-medium text-slate-700">
        Nombre del estudio
        <input
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Área
        <select
          value={area}
          onChange={(e) => setArea(e.target.value as "civil" | "penal")}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
        >
          {/* 10/12 (orden 18): Penal no se archiva; se puede cargar un estudio en cualquiera de las dos áreas. */}
          <option value="civil">Civil</option>
          <option value="penal">Penal</option>
        </select>
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Teléfono de contacto
        <input
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
        />
      </label>
      <label className="block text-sm font-medium text-slate-700">
        Email de contacto
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm outline-none focus-gold"
        />
      </label>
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
