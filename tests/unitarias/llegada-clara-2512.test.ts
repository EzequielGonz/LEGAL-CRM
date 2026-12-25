import { test } from "node:test";
import assert from "node:assert/strict";
import { pideOrigenOBajaDeDatos } from "@/lib/agentes/automaticos";
import { esEnojoConNosotros } from "@/lib/agentes/crisis-y-enojo";
import { reclamoEnMensaje, senalDeAmenaza } from "@/lib/atencion/reclamos";

// 25/12 · Los filtros de recepción cortan el contacto antes de que el mensaje llegue al bot: solo con un pedido claro.
// Todas las frases son inventadas.

const cortaAlLlegar = (t: string) => pideOrigenOBajaDeDatos(t) ?? (esEnojoConNosotros(t) ? "enojo" : null);

test("al llegar: quien trae una consulta no se corta aunque diga «dejen de», «borren» o «darme de baja»", () => {
  const siguen = [
    "dejen de mandarme el mismo mensaje y contesten mi pregunta",
    "dejen de mandar audios y escriban",
    "dejen de mandar el bot",
    "dejen de mandarme respuestas automaticas y atiendanme",
    "dejen de escribirme cosas automaticas, quiero hablar con una persona",
    "dejen de mandarme cosas que no pedi y contesten cuanto sale",
    "no me molesten los domingos",
    "no me molesten mas con preguntas, quiero el turno",
    "quiero darme de baja de galeno y entrar con ustedes",
    "como hago para darme de baja de osde y pasarme",
    "denme de baja de la otra obra social",
    "borra mi numero anterior y guarda este",
    "eliminen mi numero viejo y anoten este",
    "saquenme de la base de deudores",
    "necesito que borren mis datos del veraz",
    "de donde sacaron mi numero? igual me interesa, cuanto sale?",
    "quiero que mi ex deje de escribirme",
    "necesito una campaña para que mis clientes no dejen de escribirme",
  ];
  assert.deepEqual(siguen.filter((t) => cortaAlLlegar(t)), []);
});

test("al llegar: contar lo que hizo un tercero no es enojo con nosotros", () => {
  const siguen = [
    "Son unos ladrones, no me pagaron las vacaciones",
    "son unos chorros, me descontaron del sueldo sin avisar",
    "son unos hijos de puta, me echaron sin indemnizacion",
    "me tienen podrido los del banco con las llamadas",
    "me tienen harta en el laburo, me hacen mobbing",
    "ustedes son unos chantas, me vendieron un auto fallado",
    "que pesado es mi jefe",
  ];
  assert.deepEqual(siguen.filter((t) => cortaAlLlegar(t)), []);
});

test("al llegar: el pedido y el enojo claros se siguen cortando en el acto", () => {
  for (const t of ["Borren mis datos por favor", "eliminá mi número", "Sacame de la lista", "denme de baja", "quiero darme de baja", "borren mis datos o los denuncio"]) assert.equal(pideOrigenOBajaDeDatos(t), "baja", t);
  for (const t of ["¿De dónde sacaron mi número?", "quiero saber de donde sacaron mi numero", "necesito saber quien les dio mi numero"]) assert.equal(pideOrigenOBajaDeDatos(t), "origen", t);
  for (const t of [
    "dejen de joder", "dejen de escribirme", "dejen de mandarme mensajes por favor", "basta de mensajes", "no me jodan más", "no me molesten más", "esto es spam",
    "me tienen podrido con los mensajes", "me tienen harto", "son unos pesados", "son unos pesados todo el dia escribiendo", "ustedes son unos estafadores", "son unos hijos de puta", "andate a la mierda",
  ]) assert.equal(esEnojoConNosotros(t), true, t);
});

test("en Jurídico, denunciar o demandar es la consulta: solo es amenaza si es claramente con nosotros", () => {
  const consultas = [
    "quiero hacer la denuncia por estafa",
    "me estafaron por internet, ya hice la denuncia",
    "ya hice la denuncia por estafa en la comisaria",
    "denuncia por acoso laboral",
    "mi ex me hizo una denuncia por hostigamiento",
    "fui a defensa del consumidor y no me resolvieron nada",
    "trabaje 3 años y me echaron, los voy a demandar",
    "lo voy a denunciar a mi vecino",
    "la voy a demandar por alimentos",
    "mi abogado se va a contactar con la aseguradora",
    "les mando carta documento o espero? me deben 3 meses",
  ];
  assert.deepEqual(consultas.filter((t) => reclamoEnMensaje(t, { captado: false, juridico: true })), []);
  const contraNosotros = [
    "los voy a denunciar",
    "Los voy a denunciar por acosarme",
    "Voy a denunciarlos en defensa del consumidor",
    "los voy a denunciar por acoso en la policía",
    "dejen de molestar o los denuncio",
    "si me vuelven a escribir les mando carta documento",
    "Si siguen llamando hago la denuncia en la policía",
    "Esto es acoso, voy a hacer la denuncia",
    "Mi abogado los va a contactar",
    "LES VOY A MANDAR UNA CARTA DOCUMENTO",
    "voy a denunciar a ustedes por spam",
  ];
  assert.deepEqual(contraNosotros.filter((t) => reclamoEnMensaje(t, { captado: false, juridico: true })?.tipo !== "amenaza_legal"), []);
});

test("en los demás rubros la amenaza se lee como siempre", () => {
  for (const t of ["voy a ir a defensa del consumidor", "voy a hacer la denuncia por estafa", "me vendieron un auto fallado, los voy a demandar"]) assert.ok(senalDeAmenaza(t), t);
});
