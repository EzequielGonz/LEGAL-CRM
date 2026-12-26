/** Los temas del panel que un límite del dueño puede frenar (25/12). Puro: lo usan la intención y las restricciones. */
export type Tema = "envios" | "campanas" | "publicaciones" | "codigo" | "bots" | "chats" | "limites" | "menu" | "todo";

const FUENTES: [Tema, string][] = [
  ["campanas", "campa[ñn]a|lanzamiento"],
  ["envios", "mensaje|(?<!\\p{L})env[ií]o|whatsapp|plantilla|difusi[oó]n|recontacto"],
  ["publicaciones", "publicaci|redes|instagram|facebook|tiktok|posteo|carrusel|(?<!\\p{L})reels?(?!\\p{L})|historias"],
  ["codigo", "c[oó]digo|(?<!\\p{L})repo(?:sitorio)?(?!\\p{L})|pantalla"],
  ["bots", "(?<!\\p{L})bots?(?!\\p{L})|prompt|entrenamiento"],
  ["limites", "(?<!\\p{L})topes?(?!\\p{L})|l[ií]mite"],
  ["menu", "men[uú]"],
  ["chats", "(?<!\\p{L})chats?(?!\\p{L})|conversacion"],
];
const TEMAS = FUENTES.map(([t, f]) => [t, new RegExp(f, "iu")] as const);

/** Fuente para expresiones: algún sustantivo de los temas. */
export const NOMBRE_DE_TEMA = `(?:${FUENTES.map(([, f]) => f).join("|")})`;

export const temasDeTexto = (t: string): Tema[] => TEMAS.filter(([, re]) => re.test(t)).map(([k]) => k);
