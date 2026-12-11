import { test } from "node:test";
import assert from "node:assert/strict";
import { areasParaLineaNueva, bloqueoReactivarLinea } from "@/lib/juridico/linea-unica";
import { estadoDeVentana } from "@/lib/inbox/ventana-24h";
import { decidirComposicion } from "@/lib/chat/reapertura";

// Revisión de Ingeniería de plantillas-arreglos (06/12), arreglos de la integración.

test("orden 18 (10/12): Penal no está archivada y se ofrece para una línea nueva de Jurídico", () => {
  assert.deepEqual(areasParaLineaNueva(["civil", "penal"]), ["civil", "penal"]);
  assert.deepEqual(areasParaLineaNueva(["marketing"]), ["marketing"]);
});

test("una línea archivada no se reactiva ni vuelve a campañas", () => {
  const archivada = { archived_at: "2026-12-05T10:00:00Z", archived_reason: "Penal unificado en Civil" };
  assert.match(String(bloqueoReactivarLinea(archivada, true)), /archivada \(Penal unificado en Civil\)/);
  assert.equal(bloqueoReactivarLinea(archivada, false), null, "desactivar o renombrar sí se puede");
  assert.equal(bloqueoReactivarLinea({ archived_at: null }, true), null);
  assert.equal(bloqueoReactivarLinea(null, true), null);
});

const ahora = new Date("2026-12-06T15:00:00Z");

test("chat: si el último mensaje llegó a la línea de Penal, el texto libre no se ofrece aunque la ventana esté abierta", () => {
  const v = estadoDeVentana(
    [{ direction: "entrante", created_at: "2026-12-06T14:00:00Z", metadata: { llego_por_linea_archivada: "penal" } }],
    ahora,
  );
  assert.equal(v.cerrada, true);
  assert.equal(v.porLineaArchivada, true);
  assert.match(String(v.aviso), /línea de Penal en Meta/);
  // Si después escribe por Civil, vuelve lo normal.
  const despues = estadoDeVentana(
    [
      { direction: "entrante", created_at: "2026-12-06T13:00:00Z", metadata: { llego_por_linea_archivada: "penal" } },
      { direction: "entrante", created_at: "2026-12-06T14:30:00Z", metadata: {} },
    ],
    ahora,
  );
  assert.equal(despues.cerrada, false);
  assert.ok(!despues.porLineaArchivada);
});

test("composición: por la línea archivada solo plantilla; por QR o sin la marca, como siempre", () => {
  const reciente = new Date("2026-12-06T14:00:00Z");
  assert.equal(decidirComposicion({ ultimoEntrante: reciente, ahora, canal: "whatsapp", proveedor: "meta", llegoPorLineaArchivada: true }).modo, "plantilla");
  assert.equal(decidirComposicion({ ultimoEntrante: reciente, ahora, canal: "whatsapp", proveedor: "meta" }).modo, "texto_libre");
  assert.equal(decidirComposicion({ ultimoEntrante: reciente, ahora, canal: "whatsapp", proveedor: "wasender", llegoPorLineaArchivada: true }).modo, "texto_libre");
});
