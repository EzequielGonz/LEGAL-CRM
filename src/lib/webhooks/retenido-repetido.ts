/**
 * Cuando Meta vuelve a mandar un lote, lo que ya quedó en retenidos no puede sumar otra vez: sería la misma persona
 * contada dos veces. Acá se arma con qué buscarlo: la forma del cuerpo con los identificadores de sus mensajes y
 * estados, para comparar con `@>`. Null si algo no trae identificador o el lote es muy grande: ahí queda
 * pendiente igual, porque repetir es mejor que perder. Pura.
 */
const LARGO_MAXIMO = 1500;
const lista = (v: unknown): any[] => (Array.isArray(v) ? v : []);

export function huellaDeRetenido(payload: any): object | null {
  let incompleta = false;
  const id = (v: unknown) => {
    if (typeof v !== "string" || !v) incompleta = true;
    return v;
  };
  const entry = lista(payload?.entry).flatMap((e) => {
    const changes = lista(e?.changes).flatMap((c) => {
      const messages = lista(c?.value?.messages).map((m) => ({ id: id(m?.id) }));
      const statuses = lista(c?.value?.statuses).map((s) => ({ id: id(s?.id), status: id(s?.status) }));
      if (!messages.length && !statuses.length) return [];
      return [{ value: { ...(messages.length ? { messages } : {}), ...(statuses.length ? { statuses } : {}) } }];
    });
    const messaging = lista(e?.messaging).flatMap((m): object[] => {
      if (m?.message) return [{ message: { mid: id(m.message.mid) } }];
      if (m?.postback?.mid) return [{ postback: { mid: id(m.postback.mid) } }];
      // 26/12: un botón sin identificador o un dato de origen se reconocen por quién y cuándo. Los acuses no cuentan.
      if (m?.postback) return [{ sender: { id: id(m?.sender?.id) }, timestamp: m?.timestamp ?? id(null) }];
      if (m?.read || m?.delivery || !m?.sender?.id || !m?.timestamp) return [];
      return [{ sender: { id: m.sender.id }, timestamp: m.timestamp }];
    });
    if (!changes.length && !messaging.length) return [];
    return [{ ...(changes.length ? { changes } : {}), ...(messaging.length ? { messaging } : {}) }];
  });
  if (!entry.length || incompleta) return null;
  const huella = { entry };
  return JSON.stringify(huella).length <= LARGO_MAXIMO ? huella : null;
}
