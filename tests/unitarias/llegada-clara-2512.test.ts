import { test } from "node:test";
import assert from "node:assert/strict";
import { pideOrigenOBajaDeDatos } from "@/lib/agentes/automaticos";
import { esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { reclamoEnMensaje, senalDeAmenaza } from "@/lib/atencion/reclamos";
import { TRAMPAS } from "./soporte/frases-bajas";

// 25/12 · Los filtros de recepción cortan el contacto antes de que el mensaje llegue al bot: solo si el mensaje entero es
// el pedido, el enojo o la amenaza. Lo demás lo lee el bot, que ve la charla y también puede disculparse y cortar.
// Todas las frases son inventadas.

const cortaAlLlegar = (t: string) =>
  pideOrigenOBajaDeDatos(t) ?? (reclamoEnMensaje(t, { captado: false, juridico: true }) ? "amenaza" : esEnojoConNosotros(t) ? "enojo" : null);

test("banco de los revisores: ninguna consulta se corta al llegar", () => {
  assert.deepEqual(TRAMPAS.filter((t) => cortaAlLlegar(t)), []);
  // En los demás rubros, lo mismo: solo la amenaza entera.
  assert.deepEqual(TRAMPAS.filter((t) => senalDeAmenaza(t)), ["los denuncio ya"]);
});

test("al llegar: quien trae una consulta o habla de un tercero no se corta", () => {
  const siguen = [
    "dejen de mandar audios y escriban",
    "dejen de escribirme cosas automaticas, quiero hablar con una persona",
    "quiero darme de baja de galeno y entrar con ustedes",
    "necesito que borren mis datos del veraz",
    "de donde sacaron mi numero? igual me interesa, cuanto sale?",
    "Son unos ladrones, no me pagaron las vacaciones",
    "son unos chorros",
    "me tienen podrido los del banco con las llamadas",
    "ustedes son unos chantas, me vendieron un auto fallado",
    "que pesado es mi jefe",
    "me tienen harto",
    "no me jodas",
    "no me dan de baja y me siguen cobrando",
    "quiero darme de baja",
  ];
  assert.deepEqual(siguen.filter((t) => cortaAlLlegar(t)), []);
});

test("al llegar: el pedido y el enojo claros se siguen cortando en el acto", () => {
  for (const t of ["Borren mis datos por favor", "eliminá mi número", "Sacame de la lista", "denme de baja", "Hola, borren mi número de su base"]) assert.equal(pideOrigenOBajaDeDatos(t), "baja", t);
  for (const t of ["¿De dónde sacaron mi número?", "quiero saber de donde sacaron mi numero", "necesito saber quien les dio mi numero", "Hola, ¿quién les dio mi número? No me escriban más"]) assert.equal(pideOrigenOBajaDeDatos(t), "origen", t);
  for (const t of [
    "dejen de joder", "dejen de escribirme", "dejen de mandarme mensajes por favor", "basta de mensajes", "no me jodan más", "no me molesten más", "esto es spam",
    "me tienen podrido con los mensajes", "son unos pesados", "son unos pesados todo el dia escribiendo", "ustedes son unos estafadores", "andate a la mierda",
  ]) assert.equal(esEnojoConNosotros(t), true, t);
});

test("en Jurídico, denunciar o demandar es la consulta: solo es amenaza si dice que es con nosotros", () => {
  const consultas = [
    "quiero hacer la denuncia por estafa",
    "me estafaron por internet, ya hice la denuncia",
    "denuncia por acoso laboral",
    "fui a defensa del consumidor y no me resolvieron nada",
    "trabaje 3 años y me echaron, los voy a demandar",
    "los voy a denunciar",
    "la voy a demandar por alimentos",
    "mi abogado los va a llamar, es al seguro",
    "si me siguen llamando los de la financiera los denuncio, me ayudan?",
    "se puede denunciar el spam?",
  ];
  assert.deepEqual(consultas.filter((t) => reclamoEnMensaje(t, { captado: false, juridico: true })), []);
  const contraNosotros = [
    "Los voy a denunciar por acosarme",
    "dejen de molestar o los denuncio",
    "si me vuelven a escribir les mando carta documento",
    "Si siguen llamando hago la denuncia en la policía",
    "Esto es acoso, voy a hacer la denuncia",
    "voy a denunciar a ustedes por spam",
  ];
  assert.deepEqual(contraNosotros.filter((t) => reclamoEnMensaje(t, { captado: false, juridico: true })?.tipo !== "amenaza_legal"), []);
});

test("en los demás rubros la amenaza entera se corta igual; una consulta que la nombra, no", () => {
  for (const t of ["los voy a denunciar", "Voy a denunciarlos en defensa del consumidor", "Mi abogado los va a contactar", "LES VOY A MANDAR UNA CARTA DOCUMENTO"]) assert.ok(senalDeAmenaza(t), t);
  for (const t of ["una agencia me estafo, los quiero demandar y busco otra agencia", "me estafaron con un plan de ahorro, quiero denunciar", "quiero ir a defensa del consumidor con osde", "los voy a demandar, me chocaron"]) assert.equal(senalDeAmenaza(t), null, t);
});
