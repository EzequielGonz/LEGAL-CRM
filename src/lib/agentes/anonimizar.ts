/**
 * 06/12 · Anonimización de mensajes reales para el entrenamiento semanal (revisión de Ingeniería).
 *
 * Reglas puras, sin acceso a datos. Ante la duda se tapa: un caso de
 * prueba con una palabra de más tapada sirve igual; un dato que se escapa
 * no se puede recuperar. Lo que no se puede tapar con seguridad (fechas y
 * números de 3 cifras o más) hace que `quedanDatos` descarte la charla entera.
 *
 * Qué se tapa:
 * - correos, enlaces, usuarios (@), CUIT/CUIL, DNI, teléfonos, patentes;
 * - fechas (dd/mm, dd/mm/aa, dd/mm/aaaa y «15 de marzo de 1980»);
 * - domicilios (Av., calle, pasaje…, «… al 4500» y lo que sigue a «vivo en»);
 * - números de 3 cifras o más (salvo códigos de plan o de modelo: «OSDE 210», «Peugeot 208»);
 * - nombres: los conocidos del contacto, lo que sigue a «soy», «me llamo» y
 *   «mi nombre es» (sin importar mayúsculas), toda palabra con mayúscula
 *   inicial que no abre la oración ni está en la lista blanca (marcas, obras
 *   sociales, ciudades), la que abre la oración seguida de un verbo o pronombre
 *   que delata a una persona («Yamila pregunta…», 11/12), y nombres y apellidos
 *   frecuentes en cualquier forma.
 */

function normal(p: string): string {
  return p.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
}

function conjunto(texto: string): Set<string> {
  return new Set(texto.split(/\s+/).filter(Boolean).map(normal));
}

/** Palabras que pueden seguir a «soy» o a un saludo y no son un nombre. */
export const PALABRAS_NO_NOMBRE = conjunto(`
  de del la el los las lo un una uno unos unas que en con por para muy bien mal yo re tan medio bastante
  y e o u a al se me te le les mi mis su sus tu tus nos es era fue ser estoy esta estaba estamos
  interesado interesada cliente clienta nuevo nueva consultando buscando jubilado jubilada pensionado pensionada
  monotributista autonomo autonoma independiente empleado empleada desempleado desempleada abogado abogada
  contador contadora medico medica docente estudiante comerciante chofer remisero taxista enfermero enfermera
  mayor menor socio socia dueno duena casado casada soltero soltera viudo viuda divorciado divorciada separado separada
  titular afiliado afiliada paciente familiar particular propietario propietaria consumidor consumidora
  argentino argentina extranjero extranjera madre padre mama papa hijo hija esposo esposa marido mujer hombre
  hermano hermana abuelo abuela tio tia primo prima sobrino sobrina pareja novio novia nieto nieta
  consciente sincero sincera parte quien quienes alguien persona gente usuario usuaria
  responsable encargado encargada gerente vendedor vendedora administrador administradora
  otro otra mismo misma ese esa este esta aquel aquella ahi aca aqui
  hola buenas buenos buen dia dias tardes noches gracias ok dale si no
  quiero quisiera queria necesito necesitaria necesitaba busco consulto tengo estoy
`);

/**
 * 06/12 (revisión de Ingeniería de bots): palabras comunes que pueden ir sueltas, con mayúscula o después de un
 * saludo y no son nombres (pedidos, saludos, muletillas). Sin nombres ambiguos («Rosa», «Franco»): esos se tapan.
 */
const PALABRAS_COMUNES = conjunto(`
  quiero quisiera queria necesito necesitaria necesitaba busco buscaba consulto consulta consultas pregunto pregunta
  tengo tenia tenemos tienen tenes estoy estaba estamos vi vengo vine les los las te me nos mi mis un una el la por para
  pueden puede podes podrian podria sabes saben hacen trabajan venden
  hola holaa holis buen buena buenas buenos dia dias tardes noches gracias muchas perfecto perfecta bueno dale ok okey
  listo si no claro genial joya barbaro excelente igualmente saludos disculpa disculpe perdon exacto correcto obvio seguro
  entiendo entendido ah ahh mmm ja jaja jajaja che mira bien mal todo nada info informacion precio precios plan planes
  cuanto cuanta como que quien cuando donde porque ustedes usted vos senor senora doctor doctora chicos gente amigo amiga
  manana hoy ahora despues luego tarde temprano siempre nunca ya todavia vale hello hi
`);

/**
 * 11/12 (Dirección): verbos y pronombres que, después de una palabra con mayúscula al abrir la oración, delatan que
 * esa palabra es un nombre propio («Yamila pregunta por el plan», «Brenda me dijo»).
 */
const TRAS_NOMBRE = conjunto(`
  quiere queria quisiera pregunta preguntaba consulta consultaba necesita necesitaba dice dijo decia tiene tenia
  esta estaba busca buscaba escribe escribio llama llamo pide pidio va fue vive trabaja trabajaba paga pago cobra
  sabe vino viene manda mando habla hablo contesta contesto responde respondio acepta acepto rechaza rechazo
  me te le nos les se lo y e
`);

/** Palabras que suelen abrir una oración y no son nombres («Ayer me llamaron», «Recién te escribí»). */
const ARRANQUES = conjunto(`
  ayer anteayer recien despues antes ahora tambien igual entonces asi solo cuando donde aun hay creo capaz quizas
  tal ojala lamentablemente justo hace hice tuve fui pude puedo puede quisiera necesito sigo sigue segun aparte
  ademas encima ella el ellos ellas nosotros nosotras yo vos usted ustedes alguien nadie nada algo eso esto aquello
  mama papa mami papi abuela abuelo hijo hija mi tu su nuestra nuestro cual cuales que como cuanto cuanta perdon
`);

/** Saludos después de los que suele ir el nombre («hola, yamila acá»). */
const SALUDOS = conjunto(`hola holaa holis buenas buenos buen dia dias tardes noches`);

/** Palabras que indican que quien escribe se presenta: «Yamila acá», «yamila aca». */
const ACA = conjunto(`aca aqui`);

/** Palabras con mayúscula que no son datos de nadie (marcas, obras sociales, lugares, saludos). */
export const LISTA_BLANCA = conjunto(`
  hola buenas buenos buen dia dias tardes noches gracias muchas saludos atte atentamente ok dale info
  dios sr sra srta dr dra lic ing arq
  whatsapp instagram facebook google maps meta ads tiktok youtube web seo shopify tiendanube wordpress wix
  mercado pago libre ualá uala brubank naranja visa mastercard cabal amex
  banco nacion provincia ciudad galicia santander bbva macro icbc hsbc supervielle patagonia credicoop
  anses afip arca pami ioma osde swiss medical galeno medife omint sancor salud osecac ospe accord prevencion
  avalian hominis union personal smg obra social apross iosfa ospjn osprera ospedyc federada
  hospital italiano aleman britanico cemic sanatorio clinica
  dni cuit cuil art iva gnc suv km 0km usd ars pesos dolares
  codigo civil penal ley juzgado camara corte suprema tribunal fiscalia defensoria policia comisaria estado
  municipalidad gobierno
  toyota ford fiat chevrolet volkswagen vw renault peugeot citroen nissan honda hyundai kia jeep ram bmw audi
  mercedes benz chery byd haval baic jac dongfeng geely jetour suzuki mitsubishi subaru volvo ds mini porsche
  alfa romeo iveco
  gol trend onix cronos hilux corolla etios yaris sw4 rav4 amarok ranger kangoo partner sandero logan stepway
  duster polo virtus tera nivus taos t-cross tcross mobi argo pulse fastback toro strada tracker cruze s10
  montana spin frontier kicks versa sentra territory maverick ecosport ka fiesta focus kuga bronco compass
  renegade commander c3 c4 cactus berlingo hr-v hrv cr-v crv civic fit creta tucson sportage seltos rio
  picanto alaskan oroch kwid captur koleos master sprinter vito saveiro up voyage suran fox vento tiguan
  expert boxer ducato daily transit
  argentina uruguay chile brasil paraguay bolivia peru espana
  buenos aires caba capital federal gba conurbano cordoba rosario mendoza plata mar tucuman salta jujuy
  santa fe neuquen negro chubut misiones corrientes entre rios chaco formosa estero catamarca rioja pampa
  tierra fuego bariloche
  kocos vita compara automotores estudio juridico marketing coberturas
`);

/** Nombres y apellidos frecuentes que no son palabras comunes: se tapan en cualquier forma («carla», «CARLA»). */
export const NOMBRES_FRECUENTES = conjunto(`
  juan jose carlos jorge luis miguel javier diego daniel pablo sergio alejandro fernando ricardo roberto gustavo
  eduardo marcelo hector mario oscar ruben raul walter hugo claudio ariel gabriel martin nicolas matias
  sebastian facundo gonzalo agustin maximiliano joaquin mateo thiago benjamin bautista valentino
  ignacio federico leandro cristian emiliano leonardo rodrigo mauricio esteban andres julian adrian alberto
  alfredo ramon omar nestor osvaldo enrique fabian hernan lautaro ezequiel emanuel manuel antonio francisco
  pedro maria ana laura silvia patricia claudia graciela susana marta monica adriana alejandra andrea
  carolina cecilia daniela fernanda florencia gabriela guadalupe ines julieta karina lorena lucia mariana
  melina micaela natalia noelia paola paula romina sabrina sandra sofia valeria valentina veronica vanesa
  vanina yanina jesica jessica camila martina catalina agustina josefina emilia isabella delfina carla
  carina gisela liliana mirta beatriz elena ester alicia teresa lourdes
  gonzalez rodriguez gomez fernandez lopez martinez garcia perez sanchez diaz sosa alvarez benitez acosta
  ramirez suarez aguirre gimenez gutierrez pereyra ortiz nunez juarez cabrera ferreyra godoy dominguez
  peralta carrizo quiroga ledesma munoz ojeda ponce vazquez villalba cardozo figueroa caceres maldonado
  farias rivero roldan mendez hernandez aguero paez mansilla guzman ibanez herrera medina molina castro
  silva vega vera navarro arias vargas miranda
`);

/** Nombres que también son palabras comunes: solo se tapan con mayúscula (en cualquier lugar). */
const NOMBRES_AMBIGUOS = conjunto(`
  rosa luz paz sol pilar victoria rocio milagros abril angeles celeste soledad belen candela clara esperanza
  consuelo amparo cruz morena franco lucas tomas angel salvador santos dolores norma estela marina mercedes
  romero correa coronel rios torres flores luna moreno rojas ramos castillo lucero blanco
`);

/** Palabras que cortan la lista de nombres después de «me llamo», «soy»… */
const CORTAN = conjunto(`
  y e o u que quiero quisiera queria necesito necesitaria tengo tenemos busco consulto consulta estoy estamos
  vivo soy somos me mi te les le por para con sin de del la el los las un una al en desde hace
  les te le gracias hola info ok como cuanto cuando donde porque pero
`);

/** Códigos que llevan números y no son datos de nadie: plan de prepaga o modelo de auto. */
const CODIGOS_PERMITIDOS = /\b(?:osde|plan|peugeot|fiat|bmw|ram|serie)\s+\d{3,4}\b/giu;

const MESES = "enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre";
const PALABRA = String.raw`[\p{L}][\p{L}'’-]*`;

function escapar(t: string) {
  return t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Saca los códigos permitidos de un texto (para que no cuenten como números de 3 cifras). */
function sinCodigos(t: string): string {
  return t.replace(CODIGOS_PERMITIDOS, " ");
}

/** Tapa las presentaciones: «me llamo carla perez», «soy Martina», «te escribe Juan». */
function taparPresentaciones(t: string): string {
  const tapar = (prefijo: string, primera: string, resto: string, exigirNoComun: boolean) => {
    if (exigirNoComun && (PALABRAS_NO_NOMBRE.has(normal(primera)) || LISTA_BLANCA.has(normal(primera)))) return null;
    // Las palabras siguientes son parte del nombre hasta la primera que corta («y», «quiero», «de»…).
    const palabras = resto.split(/(\s+)/);
    let i = 0;
    let tapadas = 0;
    while (i < palabras.length) {
      const w = palabras[i];
      if (/^\s*$/.test(w)) {
        i++;
        continue;
      }
      if (tapadas >= 2 || CORTAN.has(normal(w)) || LISTA_BLANCA.has(normal(w))) break;
      tapadas++;
      i++;
    }
    return `${prefijo} [nombre]${palabras.slice(i).join("").replace(/^(?=\S)/, " ")}`;
  };
  const sigue = String.raw`(${PALABRA})((?:\s+${PALABRA}){0,2})`;
  t = t.replace(new RegExp(String.raw`(?<![\p{L}])(me llamo|mi nombre es|te escribe|les escribe|te habla|les habla)\s+${sigue}`, "giu"), (m, pre: string, primera: string, resto: string) => {
    // «me llamo» y «mi nombre es» tapan siempre la palabra que sigue.
    const fuerte = /llamo|nombre/i.test(pre);
    return tapar(pre, primera, resto, !fuerte) ?? m;
  });
  t = t.replace(new RegExp(String.raw`(?<![\p{L}])(soy)\s+${sigue}`, "giu"), (m, pre: string, primera: string, resto: string) => tapar(pre, primera, resto, true) ?? m);
  // «Habla Juan» solo al abrir la oración (en medio, «habla» suele ser el verbo).
  t = t.replace(new RegExp(String.raw`(^|[.!?¡¿,]\s*)(habla)\s+${sigue}`, "giu"), (m, a: string, pre: string, primera: string, resto: string) => {
    const r = tapar(pre, primera, resto, true);
    return r ? `${a}${r}` : m;
  });
  return t;
}

/** Recorre las palabras y tapa los nombres que quedaron (mayúscula fuera del inicio, nombres frecuentes). */
function taparNombresSueltos(t: string): string {
  const re = new RegExp(PALABRA, "gu");
  const fichas: { w: string; i: number; f: number }[] = [];
  for (const m of t.matchAll(re)) fichas.push({ w: m[0], i: m.index ?? 0, f: (m.index ?? 0) + m[0].length });
  const esInicio = (k: number) => {
    const antes = t.slice(0, fichas[k].i).replace(/[\s"«“'(]+$/u, "");
    return antes === "" || /[.!?¡¿:;…\n]$/u.test(antes);
  };
  const esMarcador = (k: number) => t[fichas[k].i - 1] === "[";
  const mayuscula = (w: string) => /^\p{Lu}/u.test(w);
  // Con mayúscula y fuera del inicio de la oración: se tapa salvo lista blanca.
  const nombreEnMedio = (k: number) => {
    const { w } = fichas[k];
    const n = normal(w);
    if (esMarcador(k) || w.length < 2 || LISTA_BLANCA.has(n)) return false;
    return mayuscula(w) && !esInicio(k);
  };
  // 06/12 (revisión de Ingeniería de bots): señales de que una palabra suelta es el nombre de quien escribe.
  const comun = (n: string) => PALABRAS_COMUNES.has(n) || CORTAN.has(n) || LISTA_BLANCA.has(n);
  const entre = (a: number, b: number) => t.slice(fichas[a].f, fichas[b].i);
  // Después de la palabra viene un corte (punto, coma, dos puntos) o el final del texto.
  const sigueCorte = (k: number) => {
    const resto = k + 1 < fichas.length ? entre(k, k + 1) : t.slice(fichas[k].f);
    return k + 1 >= fichas.length ? /^[\s.,;:!?…]*$/u.test(resto) : /^\s*[.,;:]/u.test(resto);
  };
  // La palabra que sigue es «acá», «aca» o «aquí».
  const sigueAca = (k: number) => k + 1 < fichas.length && ACA.has(normal(fichas[k + 1].w)) && /^\s+$/.test(entre(k, k + 1));
  // Abre una cláusula: inicio de la oración, después de una coma o justo después de un saludo.
  const trasSaludo = (k: number) => k > 0 && SALUDOS.has(normal(fichas[k - 1].w)) && /^[\s,!¡]+$/u.test(entre(k - 1, k));
  const abreClausula = (k: number) => esInicio(k) || (k > 0 && /,\s*$/u.test(entre(k - 1, k))) || trasSaludo(k);
  const tapar: boolean[] = fichas.map((_, k) => {
    const { w } = fichas[k];
    const n = normal(w);
    if (esMarcador(k) || LISTA_BLANCA.has(n)) return false;
    if (NOMBRES_FRECUENTES.has(n)) return true;
    // «yamila aca», «hola, yamila acá»: la palabra suelta antes de «acá» que abre la cláusula es un nombre, en
    // cualquier forma. También la que sigue a un saludo («hola yamila, quiero info»).
    if (w.length >= 2 && !comun(n) && !PALABRAS_NO_NOMBRE.has(n) && abreClausula(k) && sigueAca(k)) return true;
    if (w.length >= 2 && !comun(n) && !PALABRAS_NO_NOMBRE.has(n) && trasSaludo(k)) return true;
    if (!mayuscula(w) || w.length < 2) return false;
    // Con mayúscula en medio de la oración: nombre, salvo palabras comunes («Hola Quisiera saber»).
    if (!esInicio(k)) return !PALABRAS_COMUNES.has(n);
    // Al abrir la oración y sola antes de un punto o una coma («Yamila. Quiero info»): nombre, salvo palabras comunes.
    if (!comun(n) && !PALABRAS_NO_NOMBRE.has(n) && (sigueCorte(k) || sigueAca(k))) return true;
    // Al abrir la oración: es nombre si es uno ambiguo («Rosa») o si lo sigue otro nombre («Martina Gómez acá»).
    if (NOMBRES_AMBIGUOS.has(n)) return true;
    // 11/12 (Dirección): al abrir la oración y seguida de un verbo o pronombre que delata a una persona
    // («Yamila pregunta por el plan», «Brenda me dijo»): nombre, salvo palabras comunes que abren oraciones.
    {
      const sigT = fichas[k + 1];
      const sigN = sigT && /^\s+$/.test(t.slice(fichas[k].f, sigT.i)) && /^\p{Ll}/u.test(sigT.w) ? normal(sigT.w) : "";
      if (sigN && TRAS_NOMBRE.has(sigN) && !comun(n) && !PALABRAS_NO_NOMBRE.has(n) && !ARRANQUES.has(n) && w.length >= 3) return true;
    }
    const sig = fichas[k + 1];
    const pegado = sig && /^\s+$/.test(t.slice(fichas[k].f, sig.i));
    return !!pegado && nombreEnMedio(k + 1) && !PALABRAS_NO_NOMBRE.has(n);
  });
  let salida = "";
  let ultimo = 0;
  fichas.forEach((fi, k) => {
    if (!tapar[k]) return;
    salida += t.slice(ultimo, fi.i) + "[nombre]";
    ultimo = fi.f;
  });
  return salida + t.slice(ultimo);
}

/**
 * Saca de un texto todo dato que identifique a una persona (ver el
 * encabezado). `nombresConocidos`: nombre completo y alias del contacto, solo
 * para taparlos; no se guardan.
 */
export function anonimizarTexto(texto: string, nombresConocidos: string[] = []): string {
  let t = String(texto ?? "").replace(/\s+/g, " ").trim();
  // Códigos permitidos aparte, para que las reglas de números no los toquen.
  const guardados: string[] = [];
  t = t.replace(CODIGOS_PERMITIDOS, (m) => {
    if (guardados.length >= 26) return m;
    guardados.push(m);
    return `\uE000${String.fromCharCode(65 + guardados.length - 1)}\uE001`;
  });
  t = t
    .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[correo]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[enlace]")
    .replace(/(^|\s)@[\w.]{2,}/g, "$1[usuario]")
    .replace(/\b\d{2}[-\s.]?\d{7,8}[-\s.]?\d\b/g, "[documento]")
    .replace(/\b\d{1,2}\.\d{3}\.\d{3}\b/g, "[documento]")
    .replace(/\+?\d[\d\s().-]{6,}\d/g, "[teléfono]")
    // Fechas después de teléfonos y documentos (así «11-4444-3333» no se lee como fecha).
    .replace(/\b\d{1,2}\s*[/.-]\s*\d{1,2}(?:\s*[/.-]\s*\d{2,4})?\b/g, "[fecha]")
    .replace(new RegExp(String.raw`\b\d{1,2}\s+de\s+(?:${MESES})(?:\s+(?:de|del)\s+\d{2,4})?\b`, "giu"), "[fecha]")
    .replace(/\b[A-Z]{2}\s?\d{3}\s?[A-Z]{2}\b/g, "[patente]")
    .replace(/\b[A-Z]{3}\s?\d{3}\b/g, "[patente]")
    // Domicilios: «Av. Rivadavia 4500», «calle 12 nro 345», «Rivadavia al 4500», «vivo en …».
    .replace(new RegExp(String.raw`(?<![\p{L}])(?:av(?:enida)?\.?|calle|pasaje|pje\.?|diagonal|diag\.?|bv\.?|boulevard|bulevar|ruta)\s+(?:[\p{L}\d.'’-]+\s+){0,4}?(?:n(?:ro|°|º)?\.?\s*)?\d{1,5}\b`, "giu"), "[domicilio]")
    .replace(new RegExp(String.raw`\p{Lu}[\p{L}'’.-]*(?:\s+[\p{L}'’.-]+){0,2}\s+al\s+\d{2,5}\b`, "gu"), "[domicilio]")
    .replace(new RegExp(String.raw`(?<![\p{L}])(vivo|vive|vivimos|mi domicilio es|mi direcci[oó]n es|domicilio:|direcci[oó]n:)\s+(?:en\s+)?[^,.;!?\n]*?\d[^,.;!?\n]*`, "giu"), (_m, pre: string) => `${pre}${/^viv/i.test(pre) ? " en" : ""} [domicilio]`)
    .replace(/\b\d{3,}\b/g, "[número]");
  // Nombres conocidos del contacto (nombre completo, alias del perfil de WhatsApp).
  const palabras = new Set<string>();
  for (const n of nombresConocidos ?? []) {
    for (const p of String(n ?? "").split(/\s+/)) {
      const limpia = p.replace(/[^\p{L}]/gu, "");
      if (limpia.length >= 3 && !PALABRAS_NO_NOMBRE.has(normal(limpia))) palabras.add(limpia);
    }
  }
  for (const p of palabras) t = t.replace(new RegExp(`(?<![\\p{L}])${escapar(p)}(?![\\p{L}])`, "giu"), "[nombre]");
  t = taparPresentaciones(t);
  t = taparNombresSueltos(t);
  t = t.replace(/\uE000([A-Z])\uE001/g, (_m, l: string) => guardados[l.charCodeAt(0) - 65] ?? "");
  return t.replace(/(\[nombre\][\s,]*){2,}/g, "[nombre] ").replace(/\s+/g, " ").trim();
}

/** ¿El mensaje está escrito todo en mayúsculas? Ahí no se puede distinguir un nombre: se descarta. */
export function todoEnMayusculas(texto: string): boolean {
  const letras = String(texto ?? "").replace(/[^\p{L}]/gu, "");
  return letras.length >= 8 && !/\p{Ll}/u.test(letras);
}

/**
 * ¿Quedó algo que parezca un dato personal? Si sí, el mensaje (y la charla
 * entera) se descarta: correos, enlaces, fechas, secuencias de 3 cifras o
 * más (salvo códigos de plan o modelo) y números con forma de teléfono.
 */
export function quedanDatos(texto: string): boolean {
  const t = sinCodigos(String(texto ?? ""));
  return (
    /\d{3,}/.test(t) ||
    /@/.test(t) ||
    /https?:|www\./i.test(t) ||
    /\b\d{1,2}\s*[/.-]\s*\d{1,2}\s*[/.-]\s*\d{2,4}\b/.test(t) ||
    /\b\d{1,2}\s*\/\s*\d{1,2}\b/.test(t) ||
    /\b\d{2,4}[\s-]\d{3,4}[\s-]\d{3,4}\b/.test(t)
  );
}
