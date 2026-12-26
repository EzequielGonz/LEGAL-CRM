/** Lo que contesta el panel después de «Devolver al bot» (25/12): cómo quedó de verdad el chat. Pura. */
export function resultadoDeDevolver(d: { respondio?: boolean; sigue_con_persona?: boolean; sin_contestar?: boolean }): { ok: boolean; atiendeBot: boolean; texto: string } {
  if (d.sigue_con_persona) {
    return d.respondio
      ? { ok: true, atiendeBot: false, texto: "El bot le contestó el mensaje que estaba esperando y pasó el chat a una persona: sigue con vos." }
      : { ok: false, atiendeBot: false, texto: "El bot no pudo contestar el mensaje que estaba esperando, así que el chat sigue con vos. Contestale y, si querés, devolvéselo más tarde." };
  }
  const texto = d.respondio
    ? "Listo: el bot volvió a atender y ya le contestó el mensaje que estaba esperando."
    : d.sin_contestar
      ? "El bot volvió a atender este chat, pero el último mensaje quedó sin contestar. Miralo: si hace falta, contestale vos."
      : "Listo: el bot volvió a atender este chat. Va a responder cuando la persona escriba.";
  return { ok: true, atiendeBot: true, texto };
}
