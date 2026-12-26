/**
 * ¿Este texto es solamente un lugar? (plano 05, 3.3). Puro.
 *
 * El barrio que se le manda al comprador viene marcado de fábrica, y en ese dato la gente escribe cualquier cosa
 * («detenido en Ezeiza», «tengo asma, Lanús», «Mitre 45, Lanús»). Por eso no se buscan palabras prohibidas: se marca
 * solo si TODO el texto son lugares de esta lista. Un lugar que falte no se pierde: se ofrece sin marcar.
 */
import { normalizarTexto } from "@/lib/juridico/rama-penal";
import { PROVINCIAS_AR } from "@/lib/marketing/venta";

const CABA = `
Agronomía, Almagro, Balvanera, Barracas, Belgrano, Boedo, Caballito, Chacarita, Coghlan, Colegiales, Constitución, Flores, Floresta, La Boca, Boca,
La Paternal, Paternal, Liniers, Mataderos, Monte Castro, Monserrat, Montserrat, Nueva Pompeya, Pompeya, Núñez, Palermo, Parque Avellaneda, Parque Chacabuco,
Parque Chas, Parque Patricios, Puerto Madero, Recoleta, Retiro, Saavedra, San Cristóbal, San Nicolás, San Telmo, Vélez Sarsfield, Versalles, Villa Crespo,
Villa del Parque, Villa Devoto, Villa General Mitre, Villa Lugano, Lugano, Villa Luro, Villa Ortúzar, Villa Pueyrredón, Villa Real, Villa Riachuelo,
Villa Santa Rita, Villa Soldati, Soldati, Villa Urquiza, Abasto, Barrio Norte, Congreso, Las Cañitas, Microcentro, Once, Tribunales, Parque Centenario, Palermo Soho, Palermo Hollywood, Palermo Viejo, Bajo Flores`;

const GBA = `
Almirante Brown, Adrogué, Burzaco, Claypole, Don Orione, Glew, José Mármol, Longchamps, Malvinas Argentinas, Ministro Rivadavia, Rafael Calzada, San José, San Francisco Solano, Solano,
Avellaneda, Crucecita, Dock Sud, Gerli, Piñeyro, Sarandí, Villa Domínico, Wilde,
Berazategui, El Pato, Guillermo Enrique Hudson, Hudson, Gutiérrez, Pereyra, Plátanos, Ranelagh, Sourigues, Villa España,
Esteban Echeverría, Monte Grande, Canning, El Jagüel, Luis Guillón, 9 de Abril, Ezeiza, Carlos Spegazzini, Spegazzini, La Unión, Tristán Suárez,
Florencio Varela, Bosques, Gobernador Costa, Ingeniero Allan, Villa Vatteone, Zeballos, La Capilla,
General San Martín, San Martín, Billinghurst, José León Suárez, Loma Hermosa, San Andrés, Villa Ballester, Villa Lynch, Villa Maipú, Villa Bosch, Villa Adelina,
Hurlingham, William Morris, Villa Tesei, Ituzaingó, Villa Udaondo,
José C Paz, Tortuguitas, Grand Bourg, Los Polvorines, Pablo Nogués, Ingeniero Pablo Nogués, Villa de Mayo, Tierras Altas, Área de Promoción El Triángulo,
La Matanza, Matanza, Aldo Bonzi, Ciudad Evita, González Catán, Gregorio de Laferrere, Laferrere, Isidro Casanova, La Tablada, Tablada, Lomas del Mirador, Rafael Castillo, Ramos Mejía, San Justo, Tapiales, Villa Celina, Villa Luzuriaga, Villa Madero, 20 de Junio, Virrey del Pino, Barrio Nuevo Virrey del Pino,
Lanús, Monte Chingolo, Remedios de Escalada, Escalada, Valentín Alsina, Villa Caraza, Villa Diamante, Villa Jardín,
Lomas de Zamora, Banfield, Llavallol, Temperley, Turdera, Villa Centenario, Villa Fiorito, Fiorito, Budge, Ingeniero Budge, Villa Albertina, Santa Catalina, Parque Barón, San José de Temperley,
Merlo, San Antonio de Padua, Padua, Libertad, Mariano Acosta, Pontevedra, Parque San Martín,
Moreno, Paso del Rey, La Reja, Francisco Álvarez, Trujui, Cuartel V, Cuartel Quinto,
Morón, Castelar, El Palomar, Palomar, Haedo, Villa Sarmiento,
Quilmes, Bernal, Don Bosco, Ezpeleta, Villa La Florida, La Florida,
San Fernando, Victoria, Virreyes, San Isidro, Acassuso, Beccar, Boulogne, Boulogne Sur Mer, Martínez, Las Lomas de San Isidro,
San Miguel, Bella Vista, Muñiz, Santa María, Campo de Mayo,
Tigre, Benavídez, Dique Luján, Don Torcuato, El Talar, General Pacheco, Pacheco, Nordelta, Rincón de Milberg, Ricardo Rojas, Troncos del Talar,
Tres de Febrero, 3 de Febrero, Caseros, Churruca, Ciudad Jardín, Ciudad Jardín Lomas del Palomar, Ciudadela, José Ingenieros, Martín Coronado, Once de Septiembre, Pablo Podestá, Remedios de Escalada de San Martín, Sáenz Peña, Santos Lugares, Villa Raffo,
Vicente López, Carapachay, Florida, La Lucila, Munro, Olivos, Villa Martelli,
Escobar, Belén de Escobar, Garín, Ingeniero Maschwitz, Maschwitz, Matheu, Maquinista Savio, Loma Verde,
Pilar, Del Viso, Derqui, Presidente Derqui, Fátima, Manzanares, Manuel Alberti, Villa Rosa, La Lonja, Villa Astolfi, Zelaya,
General Rodríguez, Marcos Paz, Cañuelas, San Vicente, Alejandro Korn, Domselaar, Guernica, Presidente Perón, Perón, Brandsen, Luján, General Las Heras, Las Heras,
La Plata, Berisso, Ensenada, City Bell, Gonnet, Manuel B Gonnet, Villa Elisa, Los Hornos, Tolosa, Ringuelet, Melchor Romero, Abasto, Punta Lara, Olmos, Lisandro Olmos, Villa Elvira, Altos de San Lorenzo, San Carlos, Gorina, Hernández, Arturo Seguí, Sicardi,
Parque Leloir, Villa Insuperable, Villa Ariza, Santos Tesei, La Horqueta, Las Catonas, La Salada, Villa Constructora, Villa Scasso, El Talar de Pacheco, Los Cardales, Open Door, Lima, Verónica,
F Varela, V López, V Ballester, V Alsina, R Mejía, R Castillo, R de Escalada, I Casanova, G Catán, G de Laferrere, E Echeverría, JC Paz, J C Paz, José L Suárez, J L Suárez, S F Solano, San A de Padua, L de Zamora, L del Mirador`;

/** Los 135 partidos de la Provincia de Buenos Aires. */
const PARTIDOS = `
Adolfo Alsina, Adolfo Gonzales Chaves, Alberti, Almirante Brown, Arrecifes, Avellaneda, Ayacucho, Azul, Bahía Blanca, Balcarce, Baradero, Benito Juárez, Berazategui, Berisso, Bolívar, Bragado, Brandsen, Campana, Cañuelas,
Capitán Sarmiento, Carlos Casares, Carlos Tejedor, Carmen de Areco, Castelli, Chacabuco, Chascomús, Chivilcoy, Colón, Coronel Dorrego, Coronel Pringles, Coronel Rosales, Coronel Suárez, Daireaux, Dolores, Ensenada, Escobar,
Esteban Echeverría, Exaltación de la Cruz, Ezeiza, Florencio Varela, Florentino Ameghino, General Alvarado, General Alvear, General Arenales, General Belgrano, General Guido, General La Madrid, General Las Heras, General Lavalle,
General Madariaga, General Paz, General Pinto, General Pueyrredón, General Rodríguez, General San Martín, General Viamonte, General Villegas, Guaminí, Hipólito Yrigoyen, Hurlingham, Ituzaingó, José C Paz, Junín, La Costa, La Matanza,
La Plata, Lanús, Laprida, Las Flores, Leandro N Alem, Lezama, Lincoln, Lobería, Lobos, Lomas de Zamora, Luján, Magdalena, Maipú, Malvinas Argentinas, Mar Chiquita, Marcos Paz, Mercedes, Merlo, Monte, Monte Hermoso, Moreno, Morón,
Navarro, Necochea, Nueve de Julio, Olavarría, Patagones, Pehuajó, Pellegrini, Pergamino, Pila, Pilar, Pinamar, Presidente Perón, Puan, Punta Indio, Quilmes, Ramallo, Rauch, Rivadavia, Rojas, Roque Pérez, Saavedra, Saladillo,
Salliqueló, Salto, San Andrés de Giles, San Antonio de Areco, San Cayetano, San Fernando, San Isidro, San Miguel, San Nicolás, San Pedro, San Vicente, Suipacha, Tandil, Tapalqué, Tigre, Tordillo, Tornquist, Trenque Lauquen, Tres Arroyos,
Tres de Febrero, Tres Lomas, Veinticinco de Mayo, 25 de Mayo, Vicente López, Villa Gesell, Villarino, Zárate`;

const PAIS = `
Mar del Plata, Batán, Bahía Blanca, Punta Alta, Tandil, Olavarría, Azul, Necochea, Quequén, Miramar, Balcarce, Dolores, Chascomús, Pergamino, Junín, San Nicolás de los Arroyos, San Pedro,
Zárate, Campana, Baradero, Ramallo, Arrecifes, Capitán Sarmiento, San Antonio de Areco, San Andrés de Giles, Mercedes, Chivilcoy, Bragado, Nueve de Julio, 9 de Julio, Pehuajó, Trenque Lauquen, Lobos, Navarro, Suipacha, Saladillo, 25 de Mayo, Roque Pérez, San Miguel del Monte, Monte, Las Flores, Rauch, Ayacucho, Maipú, General Madariaga, Tres Arroyos, Coronel Suárez, Coronel Pringles, Pigüé, Lincoln, General Villegas, Salto, Rojas, Colón, Exaltación de la Cruz, Capilla del Señor, Carmen de Patagones,
Pinamar, Villa Gesell, San Clemente del Tuyú, San Clemente, Santa Teresita, Mar del Tuyú, San Bernardo, Mar de Ajó, La Costa, Partido de la Costa, Monte Hermoso,
Córdoba Capital, Villa Carlos Paz, Carlos Paz, Río Cuarto, Villa María, San Francisco, Alta Gracia, Jesús María, Río Tercero, Bell Ville, Cosquín, La Falda, Villa Allende, Río Ceballos, Unquillo, Marcos Juárez, La Calera, Villa Dolores, Cruz del Eje, Laboulaye,
Rosario, Santa Fe Capital, Rafaela, Venado Tuerto, Reconquista, Santo Tomé, Villa Gobernador Gálvez, San Lorenzo, Granadero Baigorria, Capitán Bermúdez, Funes, Roldán, Casilda, Cañada de Gómez, Esperanza, Sunchales, Villa Constitución,
Paraná, Concordia, Gualeguaychú, Concepción del Uruguay, Gualeguay, Villaguay, Chajarí, La Paz, Federación,
Mendoza Capital, Godoy Cruz, Guaymallén, Luján de Cuyo, San Rafael, General Alvear, Tunuyán, Rivadavia, Malargüe,
Rawson, Rivadavia San Juan, Chimbas, Pocito, Villa Mercedes, Merlo San Luis, La Punta, Santa Rosa, General Pico, Toay,
San Miguel de Tucumán, Yerba Buena, Tafí Viejo, Banda del Río Salí, Concepción, Aguilares, Famaillá, Lules, Santiago del Estero Capital, La Banda, Termas de Río Hondo, Frías,
Salta Capital, Orán, San Ramón de la Nueva Orán, Tartagal, General Güemes, Metán, Cafayate, San Salvador de Jujuy, Palpalá, Perico, San Pedro de Jujuy, Libertador General San Martín, Humahuaca, Tilcara, La Quiaca,
San Fernando del Valle de Catamarca, Chilecito, Resistencia, Barranqueras, Presidencia Roque Sáenz Peña, Villa Ángela, Charata, Goya, Paso de los Libres, Curuzú Cuatiá, Posadas, Oberá, Eldorado, Puerto Iguazú, Iguazú, Garupá, Apóstoles, Clorinda, Pirané,
Neuquén Capital, Plottier, Centenario, Cutral Có, Zapala, San Martín de los Andes, Junín de los Andes, Villa La Angostura, Viedma, San Carlos de Bariloche, Bariloche, General Roca, Cipolletti, Villa Regina, Allen, El Bolsón, San Antonio Oeste, Las Grutas,
Comodoro Rivadavia, Trelew, Puerto Madryn, Esquel, Rada Tilly, Río Gallegos, Caleta Olivia, El Calafate, Pico Truncado, Las Heras Santa Cruz, Ushuaia, Río Grande, Tolhuin,
Coronel Vidal, General Pirán, América, Sierra de la Ventana, San Carlos de Bolívar, Carhué, Los Toldos, Las Toninas, San Bernardo del Tuyú, Mar de las Pampas, Coronel Brandsen,
Villa Cañás, Firmat, Rufino, Gálvez, Pérez, Puerto General San Martín, Fray Luis Beltrán, Arroyo Seco, Las Parejas, Armstrong, Las Rosas, Ceres, San Jorge, Coronda,
Nueva Córdoba, Arroyito, Villa del Rosario, Río Segundo, Colonia Caroya, Deán Funes, Villa del Totoral, Oncativo, La Carlota, Mina Clavero, Malagueño, Saldán, Mendiolaza, Las Varillas, Morteros, Embalse,
Chamical, Eugenio Bustos, Tupungato, Lavalle, Caucete, Santa Lucía, Monte Caseros, Puerto Rico, Jardín América, Montecarlo, Juan José Castelli, General José de San Martín, Las Breñas, Las Lomitas, El Colorado,
Monteros, Simoca, Tafí del Valle, Alderetes, Añatuya, Quimilí, Rosario de la Frontera, Rosario de Lerma, Cerrillos, Ledesma, El Carmen, Diamante, Crespo, Nogoyá, Rosario del Tala, Chos Malal, Rincón de los Sauces, Añelo,
San Patricio del Chañar, Catriel, Choele Choel, Ingeniero Jacobacci, Dina Huapi, Sarmiento, Gaiman, Puerto Deseado, Perito Moreno, Puerto San Julián, 28 de Noviembre, Eduardo Castex, Realicó, General Acha, Victorica`;

const NOMBRES_DE_CABA = "CABA, C A B A, Capital Federal, Capital, Cap Fed, Cap Federal, Capital Fed, Ciudad Autónoma de Buenos Aires, Ciudad Autónoma Buenos Aires, Ciudad Autónoma de Bs As, Ciudad Aut de Bs As, Buenos Aires Capital";

/** Provincias, regiones y CABA: lo único que puede ir pegado a otro lugar, sin coma («Lanús Buenos Aires»). */
const NOMBRES_DE_REGIONES = `${PROVINCIAS_AR.join()}, ${NOMBRES_DE_CABA}, AMBA, GBA, G B A, Gran Buenos Aires, Gran Bs As, Conurbano, Conurbano Bonaerense, Zona Norte, Zona Sur, Zona Oeste, Bs As, BSAS, Bs Aires, Argentina`;

/**
 * Lugares que también son nombres de calles de todo el país. Dos juntos («San Martín y Belgrano») suelen ser una
 * esquina, o sea la dirección de la persona.
 */
const NOMBRES_DE_CALLES = `${PROVINCIAS_AR.join()}, Rivadavia, Belgrano, General Belgrano, San Martín, General San Martín, Moreno, 9 de Julio, Nueve de Julio, 25 de Mayo, Veinticinco de Mayo, Sarmiento, Saavedra, Lavalle, General Lavalle, General Paz,
Pueyrredón, General Pueyrredón, General Alvear, Las Heras, General Las Heras, Colón, Junín, Maipú, Suipacha, Florida, Libertad, Chacabuco, Ayacucho, Balcarce, Bolívar, Castelli, Alberti, Brandsen, Almirante Brown, Avellaneda, Paraná,
San Lorenzo, San José, Tres de Febrero, 3 de Febrero, 20 de Junio, 9 de Abril, Hipólito Yrigoyen, Pellegrini, Laprida, Leandro N Alem, Mercedes, Constitución, Azul, Dolores, Tandil, Concordia, Independencia, Alberdi, Güemes, General Güemes, General Roca`;

const ABREVIATURAS: Record<string, string> = {
  gral: "general", pte: "presidente", pres: "presidente", ing: "ingeniero", cnel: "coronel", alte: "almirante", vte: "vicente", fcio: "florencio", mte: "monte", sta: "santa", sto: "santo", stgo: "santiago", sgo: "santiago",
  cdad: "ciudad", fco: "francisco", gdor: "gobernador", gob: "gobernador", pdo: "partido", bo: "barrio", pcia: "provincia", prov: "provincia", va: "villa",
};

/** En palabras, sin tildes y con las abreviaturas completas («GRAL. SAN MARTIN» es «general san martin»). */
const palabrasDe = (t: string) =>
  normalizarTexto(t)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((p) => (Object.hasOwn(ABREVIATURAS, p) ? ABREVIATURAS[p] : p));

const lista = (nombres: string) => new Set(nombres.split(",").map((l) => palabrasDe(l).join(" ")).filter(Boolean));

const REGIONES = lista(NOMBRES_DE_REGIONES);
const CALLES = lista(NOMBRES_DE_CALLES);
const LUGARES = new Set([...REGIONES, ...lista([CABA, GBA, PARTIDOS, PAIS].join())]);
const LARGO_MAXIMO = Math.max(...[...LUGARES].map((l) => l.split(" ").length));
const PREFIJOS = new Set(["barrio", "localidad", "partido", "ciudad", "provincia", "zona"]);
const RUMBOS = new Set(["norte", "sur", "este", "oeste", "centro"]);

/**
 * Código postal, solo cuando no se confunde con la altura de una calle («Moreno 1234»): entre paréntesis, con «CP»,
 * con la letra de la provincia o en un texto que empieza con CABA. El de ocho caracteres no va: señala la cuadra.
 */
const CODIGOS_POSTALES = [
  /\(\s*(c\.?\s?p\.?\s*)?[a-z]?[1-9]\d{3}\s*\)/gi,
  /\bc\.?\s?p\.?\s*:?\s*[a-z]?[1-9]\d{3}\b/gi,
  /\b[a-hj-np-z][1-9]\d{3}\b/gi,
];
const CABA_CON_CODIGO = /^(\s*(?:caba|c\.a\.b\.a\.?|capital federal|ciudad aut[oó]noma de buenos aires)[\s,-]+)1[0-4]\d{2}\b/i;

/** El lugar con el que empieza (el nombre más largo que coincida), con su rumbo: «Lanús Oeste». */
function quitarLugar(palabras: string[], lugares: Set<string>): { nombre: string; resto: string[] } | null {
  for (let n = Math.min(LARGO_MAXIMO, palabras.length); n > 0; n--) {
    const nombre = palabras.slice(0, n).join(" ");
    if (lugares.has(nombre)) return { nombre, resto: palabras.slice(RUMBOS.has(palabras[n]) ? n + 1 : n) };
  }
  if (!PREFIJOS.has(palabras[0]) || palabras.length < 2) return null;
  return quitarLugar(palabras.slice(palabras[1] === "de" ? 2 : 1), lugares);
}

/** El lugar que nombra una parte entera («Lanús», «Lanús Buenos Aires»), o `null` si dice algo más. */
function lugarDe(palabras: string[]): string | null {
  const primero = quitarLugar(palabras, LUGARES);
  let resto = primero?.resto ?? [];
  while (resto.length) {
    const region = quitarLugar(resto, REGIONES);
    if (!region) return null;
    resto = region.resto;
  }
  return primero?.nombre ?? null;
}

/** «Lanús», «Lanús (1824)», «Lanús y Avellaneda» o «Caballito, CABA» sí; con cualquier otra cosa en el texto, no. */
export function esSoloLugar(texto: string): boolean {
  let t = texto.normalize("NFC");
  // Lo que `palabrasDe` descartaría en silencio (otro alfabeto, una arroba) tampoco es un lugar.
  if (t.length > 120 || !/^[\p{Script=Latin}\d\s.,;:/()'’|°–-]+$/u.test(t)) return false;
  t = t.replace(/\bb\s*[º°]/gi, "barrio ");
  t = t.replace(CABA_CON_CODIGO, "$1");
  for (const codigo of CODIGOS_POSTALES) t = t.replace(codigo, " ");
  const partes = t.split(/[,;:/()|–-]|\sy\s/i).map(palabrasDe).filter((p) => p.length);
  // «Lanús - Oeste»: el rumbo solo acompaña al lugar anterior.
  const lugares = partes.filter((p, i) => i === 0 || p.length > 1 || !RUMBOS.has(p[0])).map(lugarDe);
  if (!lugares.length || lugares.includes(null)) return false;
  const pareceEsquina = lugares.length > 1 && lugares.every((l) => CALLES.has(l!)) && (/\sy\s|\//i.test(t) || !REGIONES.has(lugares.at(-1)!));
  return !pareceEsquina;
}
