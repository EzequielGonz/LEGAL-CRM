// Réplica en el borrador de las 5 líneas que el commit d732608 quitó de la ruta (no toca el repo).
const TEXTO = (v, max = 500) => (typeof v === "string" ? v.trim().slice(0, max) || null : null);
const body = { contacto: { whatsapp: "5491100000000" } }; // lo que manda el formulario en el caso a
const contacto = {};
for (const k of ["whatsapp", "web", "direccion"]) { const v = TEXTO(body?.contacto?.[k], 200); if (v) contacto[k] = v; }
console.log("contacto que guardaba el código viejo en el caso a:", JSON.stringify(contacto));
