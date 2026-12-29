"use client";

import { useState } from "react";
import clsx from "clsx";
import { tomarPedido } from "@/lib/portada/pedido";

/** Cierre manual de la sesión de este dispositivo. */
export function LogoutButton({ className, label = "Cerrar sesión" }: { className?: string; label?: string }) {
  const [busy, setBusy] = useState(false);

  async function salir() {
    setBusy(true);
    tomarPedido(); // lo que quedó escrito en el inicio no pasa a quien entre después
    try {
      await fetch("/api/acceso/salir", { method: "POST" });
    } finally {
      window.location.assign("/login");
    }
  }

  return (
    <button
      type="button"
      onClick={salir}
      disabled={busy}
      className={clsx(
        "text-sm font-medium text-slate-400 transition-colors hover:text-gold-200 disabled:opacity-50",
        className
      )}
    >
      {busy ? "Cerrando..." : label}
    </button>
  );
}
