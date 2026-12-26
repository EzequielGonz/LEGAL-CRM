/**
 * ¿Un texto cuenta un caso o nombra a alguien? (25/12, etapa 2 del plan). Reglas puras.
 *
 * Se usa antes de guardar algo para los cuatro negocios. Ante la duda, avisa: es preferible pedir que se reescriba
 * una regla a compartir el nombre de un cliente. Reconoce formas de escribir, no entiende el relato: un caso
 * contado sin nombres puede pasar.
 */

const plano = (t: string) => t.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
const lista = (t: string) => new Set(plano(t).split(/\s+/).filter(Boolean));

/** Nombres propios que no son personas. Quedan afuera los que también son nombre de alguien (Julio, Abril, Domingo). */
const PROPIOS = lista(`
  meta whatsapp instagram facebook messenger google gemini claude jarvis vercel supabase metricool wasender gmail calendar
  excel tiktok youtube business manager ads api marketing juridico juridica civil penal vita kocos cobertura coberturas
  medica medicas obra social sociales autos auto km cerebro oficina laboratorio panel crm bandeja resumen perfil perfiles
  preguntale campana campanas plantilla plantillas lunes martes miercoles jueves viernes sabado sabados enero febrero marzo mayo
  junio agosto septiembre setiembre octubre noviembre diciembre argentina buenos aires caba navidad ano nuevo semana santa
  mercado libre pago hola gracias dias dia tardes noches buen buenas vip pdf`);

/** Palabras comunes: con mayúscula al empezar una frase, o después de «cliente», no son un nombre. */
const COMUNES = lista(`
  el la los las un una unos unas lo al del de a ante con contra desde en entre hacia hasta para por segun sin sobre tras
  y e o u ni pero sino si no nunca siempre jamas ya aun todavia tambien tampoco solo que quien quienes cual cuando como donde
  cuanto mientras aunque porque pues se le les me te nos su sus mi tu este esta estos estas ese esa esos esas eso esto aquel
  cada todo toda todos todas algun alguna alguno nadie nada otro otra otros otras mismo misma muy mas menos bien mal hoy ayer
  manana ahora luego despues antes recien apenas casi asi es son fue era hay ha han va
  cliente clienta clientes prospecto prospecta persona personas contacto contactos caso casos causa paciente comprador compradora
  nuevo nueva nuevos nuevas actual potencial real final anterior posible interesante frecuente particular titular
  directo directa urgente importante general feliz molesto molesta contento contenta dos tres cuatro primer primero primera
  segundo segunda ultimo ultima vez dice pide quiere llama escribe pregunta contesta responde`);

const LETRA = "\\p{L}";
const INI = `(?<![${LETRA}\\d])`;
const FIN = `(?![${LETRA}\\d])`;
const MAYUS = `\\p{Lu}${LETRA}{2,}`;
const NOMBRE = `\\p{Lu}\\p{Ll}+`;
const ROL = "cliente|clienta|prospecto|prospecta|paciente|comprador|compradora|contacto|caso|causa";
const TRATO = "se[ñn]or|se[ñn]ora|se[ñn]orita|sr|sra|srta|do[ñn]|do[ñn]a|dr|dra|doctor|doctora|lic|licenciado|licenciada|abogado|abogada|ingeniero|ingeniera";
/** Lo que hizo alguien puntual. */
const HIZO =
  "quej[oó]|pidi[oó]|dijo|llam[oó]|escribi[oó]|cont[oó]|contest[oó]|respondi[oó]|pregunt[oó]|reclam[oó]|compr[oó]|firm[oó]|pag[oó]|cancel[oó]|contrat[oó]|rechaz[oó]|acept[oó]|prefiere|quiere|quer[ií]a|necesita|vive|trabaja|debe";

/** Rol o trato y después un nombre con mayúscula: «la clienta Marta», «Al cliente, Juan», «el señor Gómez», «caso de Ana». */
const TRAS_ROL = new RegExp(`${INI}(?:${ROL}|${TRATO})${FIN}\\.?[ \\t]*[,:(«"“-]?[ \\t]*(?:de[ \\t]+|llamad[oa][ \\t]+)?`, "giu");
const EMPIEZA_NOMBRE = new RegExp(`^${MAYUS}`, "u");
/** Dos o más palabras seguidas con mayúscula inicial, también con partículas: «Juan de la Cruz». */
const SEGUIDAS = new RegExp(`${INI}${NOMBRE}(?:[ \\t]+(?:de[ \\t]+las?[ \\t]+|de[ \\t]+los[ \\t]+|del?[ \\t]+)?${NOMBRE})+${FIN}`, "gu");
/** Todo en minúscula: «el cliente juan perez se quejó». */
const EN_MINUSCULA = new RegExp(`${INI}(?:${ROL}|${TRATO})[ \\t]*,?[ \\t]+(${LETRA}{3,}(?:[ \\t]+${LETRA}{3,}){0,2}?)[ \\t]*,?[ \\t]+(?:(?:no|ya|se|me|nos|le)[ \\t]+)*(?:${HIZO})${FIN}`, "giu");
/** «don carlos», «sra gomez»: después de estos tratos va siempre un nombre. */
const TRATO_CORTO = new RegExp(`${INI}(?:sr|sra|srta|do[ñn]|do[ñn]a)\\.?[ \\t]+(${LETRA}{3,})`, "giu");
/** Un nombre solo que hace algo, o a quien se cita: «Marta pidió la baja», «lo dijo Marta». */
const HACE = new RegExp(`${INI}(${MAYUS})[ \\t]+(?:(?:no|ya|se|me|nos|le)[ \\t]+)*(?:${HIZO})${FIN}`, "gu");
const CITADO = new RegExp(`${INI}(?:${HIZO})[ \\t]+(?:a[ \\t]+)?(${MAYUS})${FIN}`, "gu");
const NUMERADO: readonly RegExp[] = [
  /\b(?:expediente|expte|p[oó]liza|dominio|patente)\b\.?\s*(?:n[°ºro.]*\s*)?[A-Z0-9-]*\d/i,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
];

const conocida = (p: string) => PROPIOS.has(plano(p)) || COMUNES.has(plano(p));
/** Participios y adverbios: «el cliente interesado pidió», «el cliente finalmente aceptó». */
const describe = (p: string) => /(?:[aei]d[oa]s?|mente)$/.test(plano(p));
const puedeSerNombre = (p: string) => !conocida(p) && !describe(p);

/** El pedazo de texto que parece nombrar a alguien o identificar un caso, o null. */
export function senalDeCaso(texto: string): string | null {
  for (const r of NUMERADO) {
    const m = r.exec(texto);
    if (m) return m[0].trim();
  }
  for (const m of texto.matchAll(TRAS_ROL)) {
    const sigue = EMPIEZA_NOMBRE.exec(texto.slice(m.index + m[0].length));
    if (sigue && !conocida(sigue[0])) return `${m[0]}${sigue[0]}`.trim();
  }
  for (const m of texto.matchAll(SEGUIDAS)) {
    if (m[0].split(/[ \t]+/).filter((p) => /^\p{Lu}/u.test(p) && !conocida(p)).length >= 2) return m[0];
  }
  for (const m of texto.matchAll(EN_MINUSCULA)) if (m[1].split(/[ \t]+/).every(puedeSerNombre)) return m[0];
  for (const m of texto.matchAll(TRATO_CORTO)) if (puedeSerNombre(m[1])) return m[0];
  for (const m of texto.matchAll(HACE)) if (puedeSerNombre(m[1])) return m[0];
  for (const m of texto.matchAll(CITADO)) if (puedeSerNombre(m[1])) return m[0];
  return null;
}
