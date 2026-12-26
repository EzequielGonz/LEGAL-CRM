import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { destinoSeguro } from "@/lib/perfil-ruta";
import { FOTO_ALTA, FOTO_ANCHA, esquinasDePared, fotoPara, matrizHacia } from "@/lib/portada/encuadre";
import type { PerfilStats } from "@/lib/perfiles-stats";
import { avisoViejo, ESCRITORIOS, IDEAS, ideaDePregunta, negociosDeSala, pendientesDe, respuestaDeIdea, saludo } from "@/lib/portada/sala";

const perfil = (slug: string, humano: number | null, sin_derivar: number | null) => ({ id: `id-${slug}`, slug, accion: { humano, sin_derivar, revision: 0 } }) as unknown as PerfilStats;
const semana = (respuestas: number | null, captados: number | null) => ({ semana: { desde: "", respuestas, captados, citas: 0, derivados: 0 } }) as never;
const armar = (e: (number | null)[], c: (number | null)[] = [0, 0, 0, 0], s: (number | null)[] = [0, 0, 0, 0]) => {
  const slugs = ESCRITORIOS.map((x) => x.slug);
  return negociosDeSala(slugs.map((x, i) => perfil(x, e[i], c[i])).reverse(), Object.fromEntries(slugs.map((x, i) => [`id-${x}`, semana(s[i], c[i])])));
};

test("sala: el orden es el de la orden 1, venga como venga de la base", () => {
  assert.deepEqual(armar([1, 2, 3, 4]).map((n) => [n.corto, n.esperan]), [["VITA", 1], ["Marketing", 2], ["Compara", 3], ["Automotores", 4]]);
});

test("sala: un negocio que no llegó queda sin dato, nunca en cero", () => {
  const ns = negociosDeSala([perfil("juridico", 2, 1), perfil("marketing", null, null)]);
  assert.equal(ns[1].esperan, null);
  assert.equal(ns[0].semana.escribieron, null);
  assert.deepEqual(pendientesDe(ns[1]), ["Sin dato"]);
  assert.deepEqual(pendientesDe(ns[1], true), ["Leyendo"]);
  // Desactivado en la base: no es una falla de lectura.
  assert.deepEqual(pendientesDe(ns[2]), ["Inactivo"]);
  assert.equal(negociosDeSala([])[2].inactivo, false);
  assert.match(saludo(ns, 9).texto, /No pude leer Marketing\.$/);
});

test("sala: cada negocio dice quién espera y qué falta derivar; «al día» solo con las dos en cero", () => {
  const dice = (e: number | null, c: number | null) => pendientesDe(armar([e, 0, 0, 0], [c, 0, 0, 0])[0]).join(" | ");
  assert.equal(dice(10, 4), "10 esperan | 4 sin derivar");
  assert.equal(dice(1, 0), "1 espera");
  assert.equal(dice(0, 2), "2 sin derivar");
  assert.equal(dice(0, 0), "Al día");
  assert.equal(dice(0, null), "Nadie espera | — sin derivar");
  assert.equal(dice(null, 4), "— esperan | 4 sin derivar");
  assert.equal(dice(1234, 0), "1.234 esperan");
});

test("sala: con un dato de antes nada afirma que está al día, y se dice la hora", () => {
  const vieja = new Date(Date.now() - 60_000).toISOString();
  const hora = new Date(vieja).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "America/Argentina/Buenos_Aires" });
  const conVieja = (e: number, c: number) => negociosDeSala(ESCRITORIOS.map((x, i) => ({ ...perfil(x.slug, i ? 0 : e, i ? 0 : c), ...(i ? {} : { deAntes: vieja }) })) as PerfilStats[], Object.fromEntries(ESCRITORIOS.map((x) => [`id-${x.slug}`, semana(0, 0)])));
  const ns = conVieja(0, 0);
  const s = saludo(ns, 9);
  assert.doesNotMatch(s.titulo + s.texto, /al día|Nadie espera /);
  assert.ok(s.texto.includes(hora) && s.texto.includes("VITA"), s.texto);
  assert.deepEqual(pendientesDe(ns[1]), ["Al día"]);
  assert.equal(pendientesDe(ns[0])[0], "Sin pendientes");
  assert.ok(pendientesDe(ns[0])[1].includes(hora));
  for (const clave of ["esperan", "derivar"] as const) {
    const { dice } = respuestaDeIdea(clave, ns);
    assert.doesNotMatch(dice, /Está todo contestado|No queda ningún/);
    assert.ok(dice.includes(hora), dice);
  }
  // Si la actualización falló entera, tampoco: todo lo que se ve es de antes.
  const todos = negociosDeSala(ESCRITORIOS.map((x) => perfil(x.slug, 0, 0)), Object.fromEntries(ESCRITORIOS.map((x) => [`id-${x.slug}`, semana(0, 0)])), {}, vieja);
  assert.doesNotMatch(JSON.stringify(saludo(todos, 9)) + todos.map((n) => pendientesDe(n)).join() + respuestaDeIdea("esperan", todos).dice, /al día|Al día|contestado/);
  assert.ok(todos.every((n) => pendientesDe(n).at(-1)!.includes(hora) && avisoViejo([n]).includes(hora)));
  // Con horas distintas no se le pone a uno la hora de otro.
  const mezcla = negociosDeSala([{ ...perfil("juridico", 0, 0), deAntes: "2026-01-02T14:55:00Z" }, { ...perfil("marketing", 0, 0), deAntes: vieja }] as PerfilStats[]);
  assert.match(avisoViejo(mezcla), /^Hay datos sin actualizar de VITA y Marketing; lo más viejo es del 0?2\/0?1 a las 11:55\.$/);
  assert.match(mezcla[0].viejo!, /^0?2\/0?1 11:55$/);
  assert.match(saludo(mezcla, 9).texto, /mirá la hora en cada negocio/);
  // Con gente esperando también se avisa.
  assert.ok(saludo(conVieja(3, 0), 9).texto.includes(hora));
});

test("Jarvis: mientras lee no afirma nada ni ofrece un botón", () => {
  for (const { clave } of IDEAS) {
    const r = respuestaDeIdea(clave, negociosDeSala([]), true);
    assert.equal(r.dice, "Estoy leyendo los cuatro negocios.");
    assert.equal(r.abrir, null);
  }
});

test("sala: el saludo suma lo leído, manda al que más espera y nombra lo que falta", () => {
  const s = saludo(armar([2, 5, null, 1]), 9);
  assert.equal(s.titulo, "8 personas esperan tu respuesta");
  assert.equal(s.texto, "Buen día. Empezá por Marketing: ahí esperan 5. No pude leer Compara.");
  assert.equal(saludo(armar([1, 0, 0, 0]), 21).titulo, "1 persona espera tu respuesta");
});

test("sala: «al día» solo si se leyó todo", () => {
  assert.match(saludo(armar([0, 0, 0, 0]), 9).texto, /Quedaste al día/);
  assert.doesNotMatch(saludo(armar([0, 0, 0, 0], [0, null, 0, 0]), 9).texto, /al día/);
  assert.doesNotMatch(JSON.stringify(saludo(armar([0, null, 0, 0]), 9)), /al día|Nadie/);
  assert.match(saludo(armar([null, null, null, null]), 9).texto, /No pude leer/);
  assert.match(saludo(armar([0, 0, 0, 0], [0, 0, 3, 0]), 9).texto, /3 captados sin derivar; empezá por Compara/);
});

test("sala: con empate va primero el de mayor prioridad", () => {
  assert.match(saludo(armar([0, 3, 3, 3]), 9).texto, /Empezá por Marketing/);
});

test("Jarvis: cada respuesta dice lo mismo que la pared y abre la lista correcta", () => {
  const r = respuestaDeIdea("esperan", armar([1, 4, 0, null]));
  assert.deepEqual(r.pared.filas.map((f) => f.valor), [4, 1, 0, null]);
  assert.equal(r.dice, "Hay 5 personas esperando y 4 son de Marketing. No pude leer Automotores.");
  assert.deepEqual(r.abrir, { negocio: 1, que: "esperan", texto: "Responder en Marketing" });
  assert.equal(respuestaDeIdea("derivar", armar([0, 0, 0, 0], [0, 0, 1, 0])).abrir?.negocio, 2);
});

test("Jarvis: sin nada pendiente no ofrece un botón, y sin leer no afirma", () => {
  for (const { clave } of IDEAS) assert.equal(respuestaDeIdea(clave, armar([0, 0, 0, 0])).abrir, null);
  assert.equal(respuestaDeIdea("derivar", armar([0, 0, 0, 0], [0, null, 0, 0])).dice, "No pude leer Marketing.");
  assert.doesNotMatch(respuestaDeIdea("esperan", armar([null, 0, 0, 0])).dice, /nadie/);
});

test("Jarvis: solo contesta al toque la pregunta exacta; lo demás va al Jarvis completo", () => {
  for (const i of IDEAS) {
    assert.equal(ideaDePregunta(i.texto), i.clave);
    assert.equal(ideaDePregunta(i.breve), i.clave === "semana" ? null : i.clave);
  }
  for (const t of ["¿quién espera respuesta en VITA?", "derivá los captados", "pausá la campaña de esta semana", "¿cómo viene la semana de Marketing?", "borrá los que esperan", ""]) assert.equal(ideaDePregunta(t), null, t);
});

test("sala: lo que se movió sigue a un toque y las direcciones viejas llevan ahí", () => {
  const sala = readFileSync("src/components/sala/sala-inicio.tsx", "utf8");
  for (const a of ["/perfiles/detalle", "/perfiles/detalle#central", "/perfiles/detalle#empresa", "/resumen", "/asistente", "/oficina", "/cerebro", "/claude", "/laboratorio"]) assert.ok(sala.includes(`href: "${a}"`), a);
  assert.match(sala, /hash === "#central" \|\| window\.location\.hash === "#empresa"/);
  assert.match(sala, /<MenuAcciones /);
  assert.match(sala, /<EditarPerfil/);
  assert.match(sala, /<LogoutButton /);
  // 24/12: maxLength corta lo pegado sin avisar.
  assert.doesNotMatch(sala, /maxLength/);
});

test("sala: el motor sale de la muestra aprobada, sin datos inventados ni salidas", () => {
  const motor = readFileSync("src/components/sala/motor.js", "utf8");
  assert.doesNotMatch(motor, /fetch\(|XMLHttpRequest|https?:\/\/(?!www\.w3\.org)|\beval\(/);
  assert.doesNotMatch(motor, /esperan:\s*\d|captados:\s*\d/);
  assert.doesNotMatch(motor, /window\.(DATOS|SALA|Pared|Puesto)\b/);
});

test("sala: lo que se le pide a Jarvis nunca viaja en la dirección y se usa una sola vez", async () => {
  const sala = readFileSync("src/components/sala/sala-inicio.tsx", "utf8");
  assert.doesNotMatch(sala, /pedido=/);
  assert.match(sala, /router\.push\("\/asistente"\)/);
  const { dejarPedido, tomarPedido } = await import("@/lib/portada/pedido");
  const guardado = new Map<string, string>();
  const g = globalThis as { sessionStorage?: unknown };
  const antes = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  try {
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) } });
    assert.equal(dejarPedido("resumen de la semana"), true);
    assert.equal(tomarPedido(), "resumen de la semana");
    assert.equal(tomarPedido(), "");
    // Si venció la sesión en el medio, no le aparece a quien entra después.
    dejarPedido("viejo", 1_000);
    assert.equal(tomarPedido(1_000 + 3 * 60_000), "");
    Object.defineProperty(globalThis, "sessionStorage", { configurable: true, get: () => { throw new Error("bloqueado"); } });
    assert.equal(dejarPedido("x"), false);
    assert.equal(tomarPedido(), "");
  } finally {
    if (antes) Object.defineProperty(globalThis, "sessionStorage", antes);
    else delete g.sessionStorage;
  }
});

test("inicio: un destino repetido en la dirección no rompe la página", () => {
  assert.equal(destinoSeguro(["/hoy", "/chats"]), null);
  assert.equal(destinoSeguro("/hoy"), "/hoy");
});

test("sala sin 3D: las cifras caen justo en las esquinas de la pantalla de la foto", () => {
  for (const [w, h] of [[390, 844], [360, 640], [768, 1024], [1440, 900], [1920, 1080], [844, 390]]) {
    const esquinas = esquinasDePared(w, h);
    const m = matrizHacia(1050, 578, esquinas).slice(9, -1).split(",").map(Number);
    [[0, 0], [1050, 0], [1050, 578], [0, 578]].forEach(([x, y], i) => {
      const d = m[3] * x + m[7] * y + m[15];
      assert.ok(Math.abs((m[0] * x + m[4] * y + m[12]) / d - esquinas[i][0]) < 0.5, `${w}x${h} x${i}`);
      assert.ok(Math.abs((m[1] * x + m[5] * y + m[13]) / d - esquinas[i][1]) < 0.5, `${w}x${h} y${i}`);
    });
  }
  // En el celular la pantalla entra entera.
  assert.ok(esquinasDePared(390, 844).every(([x]) => x > 0 && x < 390));
  assert.equal(fotoPara(390, 844).foto, FOTO_ALTA);
  assert.equal(fotoPara(844, 390).foto, FOTO_ANCHA);
});
