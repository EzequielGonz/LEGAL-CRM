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
CABA, C A B A, Capital Federal, Capital, Cap Fed, Ciudad Autónoma de Buenos Aires, Ciudad Autónoma de Bs As,
Agronomía, Almagro, Balvanera, Barracas, Belgrano, Boedo, Caballito, Chacarita, Coghlan, Colegiales, Constitución, Flores, Floresta, La Boca, Boca,
La Paternal, Paternal, Liniers, Mataderos, Monte Castro, Monserrat, Montserrat, Nueva Pompeya, Pompeya, Núñez, Palermo, Parque Avellaneda, Parque Chacabuco,
Parque Chas, Parque Patricios, Puerto Madero, Recoleta, Retiro, Saavedra, San Cristóbal, San Nicolás, San Telmo, Vélez Sarsfield, Versalles, Villa Crespo,
Villa del Parque, Villa Devoto, Villa General Mitre, Villa Lugano, Lugano, Villa Luro, Villa Ortúzar, Villa Pueyrredón, Villa Real, Villa Riachuelo,
Villa Santa Rita, Villa Soldati, Soldati, Villa Urquiza, Abasto, Barrio Norte, Congreso, Las Cañitas, Microcentro, Once, Tribunales`;

const GBA = `
AMBA, GBA, G B A, Gran Buenos Aires, Conurbano, Conurbano Bonaerense, Zona Norte, Zona Sur, Zona Oeste, Bs As, Bs Aires,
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
La Plata, Berisso, Ensenada, City Bell, Gonnet, Manuel B Gonnet, Villa Elisa, Los Hornos, Tolosa, Ringuelet, Melchor Romero, Abasto, Punta Lara, Olmos, Lisandro Olmos, Villa Elvira, Altos de San Lorenzo, San Carlos, Gorina, Hernández, Arturo Seguí`;

const PAIS = `
Argentina, Mar del Plata, Batán, Bahía Blanca, Punta Alta, Tandil, Olavarría, Azul, Necochea, Quequén, Miramar, Balcarce, Dolores, Chascomús, Pergamino, Junín, San Nicolás de los Arroyos, San Pedro,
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
Comodoro Rivadavia, Trelew, Puerto Madryn, Esquel, Rada Tilly, Río Gallegos, Caleta Olivia, El Calafate, Pico Truncado, Las Heras Santa Cruz, Ushuaia, Río Grande, Tolhuin`;

const palabrasDe = (t: string) => normalizarTexto(t).split(/[^a-z0-9]+/).filter(Boolean);

const LUGARES = new Set([...PROVINCIAS_AR, ...`${CABA},${GBA},${PAIS}`.split(",")].map((l) => palabrasDe(l).join(" ")).filter(Boolean));
const LARGO_MAXIMO = Math.max(...[...LUGARES].map((l) => l.split(" ").length));
const PREFIJOS = new Set(["barrio", "localidad", "partido", "ciudad", "provincia", "prov", "pcia", "pdo"]);
const RUMBOS = new Set(["norte", "sur", "este", "oeste", "centro"]);

/** Código postal, solo cuando no se confunde con la altura de una calle: «Moreno 1234» puede ser una dirección. */
const CODIGO_POSTAL = /\(\s*(c\.?\s?p\.?\s*)?[a-z]?[1-9]\d{3}\s*\)|\bc\.?\s?p\.?\s*:?\s*[a-z]?[1-9]\d{3}\b|(?<=\b(caba|capital federal|ciudad aut[oó]noma de buenos aires)[\s,]+)c?1\d{3}\b/gi;

/** ¿Desde `i` hasta el final son todos lugares? */
function sonLugares(palabras: string[], i: number): boolean {
  if (i === palabras.length) return true;
  if (PREFIJOS.has(palabras[i])) {
    const sigue = palabras[i + 1] === "de" ? i + 2 : i + 1;
    if (sigue < palabras.length && sonLugares(palabras, sigue)) return true;
  }
  for (let n = Math.min(LARGO_MAXIMO, palabras.length - i); n > 0; n--) {
    if (!LUGARES.has(palabras.slice(i, i + n).join(" "))) continue;
    if (sonLugares(palabras, i + n) || (RUMBOS.has(palabras[i + n]) && sonLugares(palabras, i + n + 1))) return true;
  }
  return false;
}

/** «Lanús», «Lanús (1824)» o «Caballito, CABA» sí; con cualquier otra cosa en el texto, no. */
export function esSoloLugar(texto: string): boolean {
  // Lo que `palabrasDe` descartaría en silencio (otro alfabeto, una arroba) tampoco es un lugar.
  if (!/^[\p{Script=Latin}\d\s.,;:/()'’|–-]+$/u.test(texto.normalize("NFC"))) return false;
  const palabras = palabrasDe(texto.normalize("NFC").replace(CODIGO_POSTAL, " "));
  return palabras.length > 0 && palabras.length <= 15 && sonLugares(palabras, 0);
}
