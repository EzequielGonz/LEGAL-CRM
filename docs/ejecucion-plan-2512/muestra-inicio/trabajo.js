/* Pantalla de trabajo: personas, charla y Jarvis adentro. Todo inventado, nada sale de la página. */
(function () {
'use strict';

/* ---------- datos de muestra ---------- */
// p(nombre, detalle, solapas, hora, mensajes[[yo,texto,hora]], quePaso, paso, motivo, respuesta, falta)
const p = (nom, det, sol, hora, msj, paso, prox, motivo, resp, falta) =>
  ({ nom, det, sol: sol.split(''), hora, msj: msj.map(m => ({ yo: !!m[0], t: m[1], h: m[2] })), paso, prox, motivo, resp, falta });
// solapas: c captado · p prioritario · s seguimiento
const GENTE = {
 juridico: { pro: 'la Dra. Paula S.', area: 'civil', gente: [
  p('Marta R.', 'Choque en una esquina', 'cp', '10:42', [[0,'Hola, me chocaron el auto en una esquina y el otro no quiere pasar los datos del seguro.','10:31'],[1,'Hola Marta. ¿Hubo alguien lastimado? ¿Tenés fotos o testigos?','10:35'],[0,'Nadie lastimado. Tengo fotos y un vecino que vio todo.','10:42']],
   'La chocaron y el otro conductor no entrega el seguro. Tiene fotos y un testigo; no hubo heridos.','Pedirle las fotos y la patente','Con la patente se puede ubicar la aseguradora sin depender del otro conductor.','Perfecto, Marta. Mandame las fotos, la patente del otro auto y el nombre del vecino. Con eso lo revisa una abogada.','la patente, las fotos y los datos del testigo'),
  p('Julián P.', 'Alquiler y depósito', 'cp', '9:58', [[0,'Entregué el departamento hace dos meses y no me devuelven el depósito.','9:50'],[1,'Hola Julián. ¿Firmaron algo al entregar las llaves?','9:53'],[0,'Sí, un acta. Dice que estaba todo en orden.','9:58']],
   'Devolvió el departamento hace dos meses y no recuperó el depósito. Tiene acta de entrega sin reclamos.','Pedir el contrato y el acta','El acta firmada es la prueba más fuerte: conviene tenerla antes de derivar.','Julián, con esa acta tenés una buena base. ¿Me mandás foto del contrato y del acta? Así lo mira una profesional.','el contrato y la foto del acta'),
  p('Elena G.', 'Sucesión', 'cs', 'Ayer', [[0,'Falleció mi papá y con mis hermanos no sabemos por dónde empezar con la casa.','17:12'],[1,'Lo siento mucho, Elena. ¿Sabés si dejó testamento?','17:20'],[0,'Creo que no. Lo hablo con mis hermanos y te aviso.','17:41']],
   'Quiere iniciar la sucesión por la casa del padre. Cree que no hay testamento; lo consulta con sus hermanos.','Retomar mañana con suavidad','Quedó en avisar. Un recordatorio corto la ayuda sin apurarla.','Hola Elena, ¿pudieron hablarlo? Cuando quieran te cuento qué papeles juntar para empezar. Sin apuro.','saber si hay testamento y cuántos herederos son'),
  p('Raúl M.', 'Alquiler, aumento', 's', 'Lun', [[0,'Me quieren subir el alquiler antes de lo que dice el contrato.','11:02'],[1,'Raúl, ¿me mandás la cláusula donde figura el aumento?','11:15']],
   'Consulta por un aumento antes de fecha. Le pedimos la cláusula y todavía no la mandó.','Recordarle la cláusula','Sin ese texto no se puede decir si el aumento corresponde.','Raúl, cuando puedas mandame la parte del contrato que habla del aumento y lo revisamos.','la cláusula del contrato'),
  p('Carla V.', 'Choque en moto', 'p', '8:15', [[0,'Buen día. Me caí de la moto porque un auto abrió la puerta. ¿Se puede reclamar?','8:15']],
   'Se cayó de la moto cuando un auto abrió la puerta. Todavía nadie le contestó.','Contestar ahora','Es el primer mensaje y ya está esperando.','Hola Carla, ¿estás bien? Contame si te atendieron en algún lado y si quedaron los datos del auto.','saber si tuvo atención médica y los datos del auto'),
  p('Nora S.', 'Choque estacionada', 'cp', '7:50', [[0,'Me chocaron el auto estacionado y tengo la filmación de un comercio.','7:41'],[1,'Hola Nora. ¿Se ve la patente en la filmación?','7:44'],[0,'Sí, se ve clarita. Ya la guardé.','7:50']],
   'Le chocaron el auto estacionado. Un comercio lo filmó y la patente se ve.','Pedirle la filmación','Es la prueba del choque y conviene guardar una copia cuanto antes.','Muy bien, Nora. Mandame la filmación y una foto del daño, así lo revisa una abogada.','la filmación y las fotos del daño'),
  p('Pablo D.', 'Alquiler, garantía', 'p', 'Ayer', [[0,'El dueño no quiere renovar y me pide que me vaya antes. ¿Puede hacer eso?','20:05']],
   'Pregunta si le pueden pedir que deje el alquiler antes de tiempo. Sin respuesta todavía.','Contestar ahora','Escribió anoche y sigue esperando.','Hola Pablo, depende de lo que diga el contrato. ¿Hasta qué fecha está firmado?','la fecha de fin del contrato')]},
 marketing: { pro: 'Lucía F.', area: 'cuentas', gente: [
  p('Diego A.', 'Panadería, redes', 'cp', '11:05', [[0,'Tengo una panadería y las redes muertas. ¿Ustedes se ocupan de todo?','10:52'],[1,'Hola Diego. Sí, podemos ocuparnos. ¿Qué te gustaría que pase con las redes?','10:58'],[0,'Que entren pedidos de tortas, sobre todo fines de semana.','11:05']],
   'Dueño de una panadería. Quiere que las redes traigan pedidos de tortas los fines de semana.','Proponer una llamada corta','Ya dijo qué quiere lograr: con 15 minutos se arma una propuesta a medida.','Buenísimo, Diego. ¿Te viene bien una llamada de 15 minutos mañana a las 11 para ver fotos y armar la propuesta?','el horario de la llamada y la zona de reparto'),
  p('Sofía L.', 'Estudio de pilates', 'cs', '9:20', [[0,'Vi lo que hacen. Abro un estudio de pilates en marzo.','9:11'],[1,'Qué bueno, Sofía. ¿En qué barrio?','9:14'],[0,'En Caballito. Quiero llegar con la agenda llena.','9:20']],
   'Abre pilates en Caballito en marzo. Quiere arrancar con alumnos ya anotados.','Armar un plan de apertura','La fecha manda: conviene empezar un mes antes.','Sofía, para llegar con la agenda llena arrancaríamos en febrero. ¿Te paso un plan de apertura para que lo veas?','el día de apertura y los horarios'),
  p('Hernán T.', 'Ferretería', 's', 'Ayer', [[0,'¿Cuánto sale manejar las redes?','16:40'],[1,'Depende de lo que necesites. ¿Publicar solo o también publicidad?','16:48']],
   'Preguntó precio por las redes de su ferretería. No contestó qué servicio necesita.','Darle dos opciones claras','Con una elección simple es más fácil que responda.','Hernán, para orientarte: ¿querés que solo publiquemos, o también hacer publicidad en tu zona?','saber si quiere publicidad paga'),
  p('Nadia C.', 'Tienda de ropa', 'p', '8:47', [[0,'Hola, necesito ayuda para vender por Instagram antes de la temporada.','8:47']],
   'Quiere vender ropa por Instagram antes de la temporada. Espera primera respuesta.','Contestar ahora','Tiene apuro por la temporada.','Hola Nadia, te ayudamos. ¿Ya vendés por Instagram o sería la primera vez?','saber si ya vende y para cuándo lo necesita'),
  p('Bruno E.', 'Gimnasio, publicidad', 'p', '7:58', [[0,'Tengo un gimnasio y quiero hacer publicidad en el barrio. ¿Cómo trabajan?','7:58']],
   'Quiere publicidad en el barrio para su gimnasio. Espera primera respuesta.','Contestar ahora','Todavía no recibió ninguna respuesta.','Hola Bruno, primero vemos a quién querés llegar. ¿En qué barrio está el gimnasio?','el barrio y el objetivo')]},
 coberturas_medicas: { pro: 'Mariano D.', area: 'asesor', gente: [
  p('Laura B.', 'Plan para familia', 'cp', '10:20', [[0,'Busco cobertura para mí y mis dos hijos. Hoy no tenemos nada.','10:08'],[1,'Hola Laura. ¿Qué edades tienen y en qué zona viven?','10:12'],[0,'Yo 36, ellos 7 y 4. En Lanús.','10:20']],
   'Quiere cubrir a ella y dos hijos de 7 y 4 en Lanús. Hoy no tienen cobertura.','Preguntar si trabaja en relación de dependencia','Cambia cuánto paga: puede derivar aportes.','Gracias, Laura. ¿Trabajás en relación de dependencia o sos monotributista? Con eso te comparo las opciones.','saber su situación laboral'),
  p('Martín O.', 'Monotributista', 'cs', '9:05', [[0,'Soy monotributista y quiero cambiar de obra social, la mía no tiene turnos.','8:57'],[1,'Martín, ¿qué es lo que más usás? ¿Clínicos, especialistas, estudios?','9:00'],[0,'Traumatólogo y kinesio.','9:05']],
   'Monotributista que quiere cambiar por falta de turnos. Usa traumatología y kinesiología.','Comparar dos planes con buena kinesio','Es lo que más usa y por lo que se quiere ir.','Martín, te preparo una comparación de dos opciones mirando traumatólogos y kinesio cerca tuyo. ¿En qué barrio estás?','el barrio'),
  p('Rosa N.', 'Jubilada', 's', 'Ayer', [[0,'Me jubilé y quiero saber si puedo conservar mi cobertura.','15:30'],[1,'Rosa, se puede en varios casos. ¿Cuál tenés hoy?','15:45']],
   'Recién jubilada, quiere mantener su cobertura. Falta que diga cuál tiene.','Volver a preguntar, en simple','Sin el nombre de la cobertura no se puede responder.','Rosa, cuando tengas a mano tu credencial decime qué nombre figura y te explico cómo seguir.','el nombre de su cobertura actual'),
  p('Tomás E.', 'Primer trabajo', 'p', '8:30', [[0,'Empecé a trabajar en blanco, ¿puedo elegir obra social?','8:30']],
   'Primer empleo en blanco, pregunta si puede elegir. Todavía sin respuesta.','Contestar ahora','Es una duda corta y está esperando.','Hola Tomás, en muchos casos se puede elegir. ¿En qué rubro empezaste a trabajar?','el rubro y la fecha de ingreso'),
  p('Julia F.', 'Pareja sin cobertura', 'c', 'Ayer', [[0,'Queremos cobertura para los dos. Vivimos en Quilmes.','18:20'],[1,'Hola Julia. Te preparo las opciones. ¿Me decís las edades?','18:31']],
   'Busca cobertura para ella y su pareja en Quilmes. Falta que pase las edades.','Esperar las edades','El último mensaje es nuestro: conviene darle un rato.','Julia, cuando puedas pasame las dos edades y te mando las opciones.','las edades de los dos')]},
 agencia_0km: { pro: 'Sergio K.', area: 'vendedor', gente: [
  p('Gustavo H.', 'Pickup, entrega usado', 'cp', '10:55', [[0,'Me interesa una pickup. Tengo un usado 2018 para entregar.','10:40'],[1,'Hola Gustavo. ¿Cuántos kilómetros tiene tu usado?','10:46'],[0,'82 mil. ¿Puedo ir el sábado a verla?','10:55']],
   'Quiere una pickup y entrega un usado 2018 con 82 mil km. Pide ir el sábado.','Confirmar la visita del sábado','Pidió ir: es el momento de fijar la hora.','Gustavo, te espero el sábado. ¿Te queda bien a las 10? Traé el usado así lo vemos.','la hora de la visita'),
  p('Paola Q.', 'Auto chico, cuotas', 's', '9:34', [[0,'¿Tienen algún auto chico en cuotas?','9:24'],[1,'Sí, Paola. ¿Tenés una entrega pensada?','9:28'],[0,'Algo puedo poner, lo tengo que ver.','9:30'],[1,'Dale. Cuando lo tengas, decime un monto y te armo las cuotas.','9:34']],
   'Busca un auto chico financiado. Tiene algo para la entrega, sin monto definido.','Ofrecer una simulación','Con una cuota estimada decide cuánto poner.','Paola, si me decís un monto aproximado de entrega te preparo una simulación de cuotas, sin compromiso.','el monto de la entrega'),
  p('Ramiro S.', 'Utilitario', 'p', '8:05', [[0,'Necesito un utilitario para repartir. ¿Hay entrega inmediata?','8:05']],
   'Necesita un utilitario para reparto y pregunta por entrega inmediata. Sin respuesta.','Contestar ahora','Lo necesita para trabajar.','Hola Ramiro, lo consulto. ¿Cuánta carga necesitás llevar por viaje?','la carga y para cuándo lo necesita'),
  p('Inés W.', 'SUV mediana', 's', 'Vie', [[0,'Estoy mirando una SUV pero recién para marzo.','18:02'],[1,'Perfecto, Inés. Te escribo cuando se acerque la fecha.','18:10']],
   'Mira una SUV para marzo. Quedamos en escribirle más cerca.','Dejar un recordatorio','Faltan meses: anotarlo evita perderla.','Hola Inés, ¿seguís pensando en la SUV? Puedo mostrarte lo que hay disponible.','saber el color y la versión')]}
};

const SOLAPAS = [['c','Captados'],['p','Prioritarios'],['s','Seguimiento'],['t','Todas']];
const CUANDO = ['Hoy 18:00','Mañana 9:00','Lunes'];

/* ---------- materiales: se dibujan una sola vez ---------- */
let TEX = null;
function materiales() {
  if (TEX) return TEX;
  let s = 7; const azar = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lienzo = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return 'url(' + c.toDataURL() + ')'; };
  const luz = a => `rgba(255,244,225,${a})`, sombra = a => `rgba(0,0,0,${a})`;
  const grano = (g, w, h, n, a) => { for (let i = 0; i < n; i++) { g.fillStyle = azar() > .5 ? luz(azar() * a) : sombra(azar() * a * 2); g.fillRect(azar() * w, azar() * h, 1.2, 1.2); } };
  TEX = {
    // cuero: poros con luz arriba a la izquierda y sombra abajo
    juridico: lienzo(220, 220, (g, w, h) => {
      for (let i = 0; i < 900; i++) { const x = azar() * w, y = azar() * h, r = 1.6 + azar() * 2.8;
        for (const [dx, dy] of [[0,0],[-w,0],[0,-h],[-w,-h]]) {
          g.lineWidth = 1; g.strokeStyle = sombra(.34); g.beginPath(); g.arc(x + dx, y + dy, r, -.2, 2); g.stroke();
          g.strokeStyle = luz(.09); g.beginPath(); g.arc(x + dx, y + dy, r, 3, 5); g.stroke(); } }
      grano(g, w, h, 2500, .07); }),
    // imprenta: trama de puntos a 45 grados
    marketing: lienzo(14, 14, g => { for (const [x, y] of [[3.5,3.5],[10.5,10.5]]) { g.fillStyle = sombra(.55); g.beginPath(); g.arc(x + .8, y + .8, 2.5, 0, 7); g.fill(); g.fillStyle = luz(.13); g.beginPath(); g.arc(x, y, 2.3, 0, 7); g.fill(); } }),
    // tejido: urdimbre y trama alternadas
    coberturas_medicas: lienzo(64, 64, (g, w, h) => {
      for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) { const v = ((x + y) / 8) % 2;
        for (let k = 1; k < 8; k += 3) { g.fillStyle = luz(.11); v ? g.fillRect(x, y + k, 7, 1) : g.fillRect(x + k, y, 1, 7); g.fillStyle = sombra(.3); v ? g.fillRect(x, y + k + 1, 7, 1) : g.fillRect(x + k + 1, y, 1, 7); } }
      grano(g, w, h, 300, .1); }),
    // aluminio cepillado: hebras horizontales largas
    agencia_0km: lienzo(400, 200, (g, w, h) => { for (let i = 0; i < 2600; i++) { const x = azar() * w, y = azar() * h, l = 30 + azar() * 160; g.fillStyle = azar() > .5 ? luz(azar() * .16) : sombra(azar() * .2); g.fillRect(x, y, l, 1); g.fillRect(x - w, y, l, 1); } }),
    nogal: lienzo(480, 480, (g, w, h) => { g.fillStyle = '#3a261c'; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) { const x = azar() * w, a = 3 + azar() * 9, f = azar() * 6; g.strokeStyle = azar() > .6 ? 'rgba(211,154,98,.13)' : sombra(.22); g.lineWidth = .6 + azar() * 2.4; g.beginPath(); for (let y = 0; y <= h; y += 12) g.lineTo(x + Math.sin(y / h * 6.283 + f) * a, y); g.stroke(); }
      for (let x = 0; x < w; x += 160) { g.fillStyle = sombra(.6); g.fillRect(x, 0, 3, h); g.fillStyle = luz(.1); g.fillRect(x + 3, 0, 1, h); } }),
    papel: lienzo(160, 160, (g, w, h) => grano(g, w, h, 3200, .09))
  };
  return TEX;
}

/* ---------- estado ---------- */
let R = null, $ = {}, n = 0, anterior = null;
const EST = [];
const esc = s => String(s).replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const neg = () => window.DATOS.negocios[n];
const est = (k = n) => EST[k] || (EST[k] = { solapa: 'c', sel: 0, per: GENTE[window.DATOS.negocios[k].id].gente.map(g => ({ ...g, msj: g.msj.slice(), borrador: '', sug: g.resp, usada: null, antes: null, pedido: '', record: null, confirma: false, derivado: false, preguntas: [] })) });
const per = () => est().per[est().sel];
const pro = () => GENTE[neg().id].pro;
const pila = q => q.nom.split(' ')[0];
const punto = s => /[.?!]$/.test(s) ? s : s + '.';
const espera = q => !q.derivado && !q.msj[q.msj.length - 1].yo;
// una sola definición de cada grupo: de acá salen las solapas y las cifras de toda la muestra
const enSolapa = (q, s) => s === 't' || (s === 'p' ? espera(q) : s === 'c' ? !q.derivado && q.sol.includes('c') : q.sol.includes(s));
const cuantos = (k, s) => est(k).per.filter(q => enSolapa(q, s)).length;
function publicar(k) {
  Object.assign(window.DATOS.negocios[k], { esperan: cuantos(k, 'p'), captados: cuantos(k, 'c'), seguimiento: cuantos(k, 's') });
  api.alCambiar?.(k);
}
// una cosa por vez: celular, zoom al 200 % y celular acostado (igual que en trabajo.css)
const UNA = '(max-width:760px), (max-height:500px) and (max-width:1000px)';
const movil = () => matchMedia(UNA).matches;
const avisar = t => { $.aviso.textContent = ''; setTimeout(() => $.aviso.textContent = t, 30); };

// vuelve a dibujar una zona sin perder el foco ni el desplazamiento
function pintar(zona, html) {
  const a = document.activeElement, f = a && zona.contains(a) && a.dataset.f;
  const sc = zona.querySelector('.tr-scroll'), y = sc ? sc.scrollTop : 0;
  zona.innerHTML = html;
  const s2 = zona.querySelector('.tr-scroll'); if (s2) s2.scrollTop = y;
  if (f) foco(f);
}
const foco = f => { const e = R.querySelector(`[data-f="${f}"]`); if (e) e.focus({ preventScroll: false }); };
const vista = v => { R.dataset.vista = v; };
let base = 0, hondo = 0, destino = null; // pasos anotados en el historial
const alFinal = () => { const m = $.charla.querySelector('.tr-msjs'); if (m) m.scrollTop = m.scrollHeight; };
function irA(v) {
  if (!movil()) return;
  const antes = R.dataset.vista;
  vista(v); alFinal();
  const deshacer = () => { hondo--; vista(antes); alFinal(); foco(destino || (antes === 'lista' ? 'per-' + est().sel : 'a-jarvis')); destino = null; };
  if (window.Paso) { hondo++; window.Paso.abrir(deshacer); }
}
function atras(f) {
  destino = f || null;
  if (hondo && window.Paso) return window.Paso.volver();
  const v = R.dataset.vista === 'jarvis' ? 'charla' : 'lista';
  vista(v); alFinal(); foco(destino || (v === 'lista' ? 'per-' + est().sel : 'a-jarvis')); destino = null;
}

/* ---------- dibujo ---------- */
function marbete(q) {
  if (q.derivado) return ['ok', 'Derivación hecha'];
  if (q.record) return ['rec', 'Recordatorio: ' + q.record];
  return espera(q) ? ['esp', 'Espera tu respuesta'] : ['', 'Le toca contestar'];
}
function lista() {
  const E = est(), todos = E.per.map((q, i) => [q, i]), ver = todos.filter(([q]) => enSolapa(q, E.solapa));
  const fuera = todos.filter(([q]) => !enSolapa(q, E.solapa) && espera(q));
  const fila = ([q, i]) => { const [c, t] = marbete(q), u = q.msj[q.msj.length - 1];
    return `<li><button type="button" class="tr-persona" data-f="per-${i}" data-per="${i}" ${i === E.sel ? 'aria-current="true"' : ''}>
      <span class="tr-ficha" aria-hidden="true">${esc(q.nom[0])}</span>
      <span class="tr-quien"><b>${esc(q.nom)}</b><time>${q.hora}</time></span>
      <span class="tr-ultimo">${u.yo ? 'Vos: ' : ''}${esc(u.t)}</span>
      <span class="tr-marbete ${c}">${t}</span></button></li>`; };
  pintar($.lista, `<div class="tr-solapas" role="tablist" aria-label="Filtrar personas">${SOLAPAS.map(([k, t]) =>
    `<button type="button" role="tab" id="tr-sol-${k}" data-f="sol-${k}" data-sol="${k}" aria-selected="${E.solapa === k}" tabindex="${E.solapa === k ? 0 : -1}" aria-controls="tr-personas">${t} <b>${cuantos(n, k)}</b></button>`).join('')}</div>
  <div class="tr-scroll" id="tr-personas" role="tabpanel" aria-labelledby="tr-sol-${E.solapa}"><ul>${ver.map(fila).join('') || `<li class="tr-vacio">${E.solapa === 'p' ? 'No queda nadie esperando tu respuesta.' : 'No hay nadie en esta lista.'}</li>`}</ul>
  ${fuera.length ? `<h3 class="tr-aparte">También esperan respuesta</h3><ul>${fuera.map(fila).join('')}</ul>` : ''}</div>`);
}
// la carpeta física de cada persona: en qué etapa está y qué falta
const CARPETA = { juridico: 'Expediente', marketing: 'Prueba de imprenta', coberturas_medicas: 'Credencial de consulta', agencia_0km: 'Ficha de venta' };
const ETAPAS = ['Escribió', 'Dio datos', 'Captado', 'Derivado'];
function carpeta(q, sella) {
  const e = q.derivado ? 3 : q.sol.includes('c') ? 2 : q.msj.filter(m => !m.yo).length > 1 ? 1 : 0;
  return `<div class="tr-carpeta${q.derivado ? ' ida' : ''}"><span class="tr-rotulo">${CARPETA[neg().id]}</span>
    <div class="tr-hoja-c">
      <ol class="tr-camino" aria-label="Etapa: ${ETAPAS[e]}">${ETAPAS.map((t, i) => `<li class="${i <= e ? 'hecho' : ''}${i === e ? ' aqui' : ''}" ${i === e ? 'aria-current="step"' : ''}>${t}</li>`).join('')}</ol>
      <p><span class="tr-etapa">${ETAPAS[e]}. </span><b>${q.derivado ? 'Lo tiene' : 'Falta'}:</b> ${esc(q.derivado ? pro() + ', ' + GENTE[neg().id].area : q.falta)}</p>
      ${q.derivado ? `<span class="tr-estampa${sella ? ' cae' : ''}" aria-hidden="true">Derivado</span>` : ''}
    </div></div>`;
}
function charla(sella) {
  const q = per();
  pintar($.charla, `<header class="tr-ch-cab">
    <button type="button" class="tr-bt tr-solo-movil" data-ir="lista" data-f="a-lista" aria-label="Volver a la lista de personas">‹</button>
    <div><h2 id="tr-con" tabindex="-1" data-f="con">${esc(q.nom)}</h2><p>${esc(q.det)}</p></div>
  </header>
  ${carpeta(q, sella)}
  <ol class="tr-msjs tr-scroll" id="tr-msjs" aria-label="Mensajes con ${esc(q.nom)}">${q.msj.map(m =>
    `<li class="${m.yo ? 'yo' : 'el'}${m.nuevo ? ' nuevo' : ''}"><span class="tr-sr">${m.yo ? 'Vos' : esc(pila(q))}: </span><p>${esc(m.t)}</p><small>${m.h}${m.nuevo ? ' · Enviado en la muestra' : ''}</small></li>`).join('')}</ol>
  <button type="button" class="tr-asoma tr-solo-movil" data-ir="jarvis" data-f="a-jarvis"><span class="tr-lente" aria-hidden="true"></span><span><b>Jarvis te sugiere</b>${esc(sugerido(q)[0])}</span><i aria-hidden="true">›</i></button>
  <form class="tr-escribir" id="tr-form">
    <label for="tr-mensaje" class="tr-sr">Mensaje para ${esc(q.nom)}</label>
    <textarea id="tr-mensaje" data-f="mensaje" rows="3" placeholder="Escribile a ${esc(pila(q))}">${esc(q.borrador)}</textarea>
    <button type="submit" class="tr-bt tr-principal" data-f="enviar">Enviar</button>
  </form>`);
  alFinal();
}
function sugerido(q) {
  if (q.derivado) return ['Esperar a ' + pro(), 'Ya tiene el caso. Si escribís vos también, se cruzan.'];
  if (q.msj[q.msj.length - 1].nuevo) return ['Esperar la respuesta de ' + pila(q), 'Le escribiste recién. Insistir ahora molesta.'];
  return [q.prox, q.motivo];
}
function jarvis(entra) {
  const q = per(), [paso, motivo] = sugerido(q), usada = q.derivado || q.sug === q.usada;
  pintar($.jarvis, `<header class="tr-j-cab">
    <button type="button" class="tr-bt tr-solo-movil" data-ir="charla" data-f="a-charla" aria-label="Volver a la charla">‹</button>
    <span class="tr-lente" aria-hidden="true"></span>
    <div><h2 id="tr-jt" tabindex="-1" data-f="jt">Jarvis</h2><p>Mirando la charla con ${esc(q.nom)}</p></div>
  </header>
  <div class="tr-scroll tr-j-cuerpo${entra ? ' entra' : ''}">
    <section><h3>Qué pasó</h3><p class="tr-paso">${esc(q.paso)}</p></section>
    <section class="tr-proximo"><h3>Próximo paso</h3><p><strong>${esc(paso)}</strong></p><p class="tr-motivo">${esc(motivo)}</p></section>
    <section><h3><label for="tr-sug">Respuesta lista para editar</label></h3>
      <div class="tr-hoja"><textarea id="tr-sug" data-f="sug" rows="4">${esc(q.sug)}</textarea></div>
      <button type="button" class="tr-bt${usada ? '' : ' tr-principal'} tr-ancho" data-acc="pasar" data-f="pasar">Pasar al mensaje</button></section>
    <section><h3 id="tr-rec-t">Recordarme</h3><div class="tr-teclas" role="group" aria-labelledby="tr-rec-t">${CUANDO.map((c, i) =>
      `<button type="button" data-rec="${i}" data-f="rec-${i}" aria-pressed="${q.record === c}">${c}</button>`).join('')}</div></section>
    <section class="tr-derivar">${q.derivado
      ? `<div class="tr-caja ok"><p>${esc(punto(`Derivaste a ${pila(q)} con ${pro()}`))}</p><button type="button" class="tr-bt" data-acc="deshacer" data-f="deshacer">Deshacer</button></div>`
      : q.confirma
      ? `<div class="tr-caja" role="group" aria-labelledby="tr-conf"><p id="tr-conf">¿Derivás a ${esc(pila(q))} con ${esc(pro())}? Le llega el resumen. A ${esc(pila(q))} no se le manda nada.</p><div class="tr-dos"><button type="button" class="tr-bt tr-principal" data-acc="si" data-f="si">Sí, derivar</button><button type="button" class="tr-bt" data-acc="no" data-f="no">Cancelar</button></div></div>`
      : `<button type="button" class="tr-bt tr-ancho" data-acc="derivar" data-f="derivar">Derivar a un profesional</button>`}</section>
    <ul class="tr-respuestas" aria-live="polite">${q.preguntas.map(x => `<li><b>${esc(x.t)}</b><p>${esc(x.r)}</p>${
      x.opciones ? `<div class="tr-opciones">${OPCIONES.map((o, i) => `<button type="button" class="tr-bt" data-pide="${i}" data-f="op-${i}">${o}</button>`).join('')}</div>` : ''}${
      x.cambio && q.antes !== null ? '<div class="tr-opciones"><button type="button" class="tr-bt" data-acc="revertir" data-f="revertir">Deshacer el cambio</button></div>' : ''}</li>`).join('')}</ul>
  </div>
  <form class="tr-pedir" id="tr-pedir">
    <label for="tr-pedido">Pedile algo a Jarvis sobre ${esc(pila(q))}</label>
    <div><input id="tr-pedido" data-f="pedido" autocomplete="off" placeholder="Pedile algo: ¿qué falta?" value="${esc(q.pedido)}"><button type="submit" class="tr-bt" data-f="preguntar">Pedir</button></div>
  </form>`);
  if (entra) $.jarvis.querySelector('.tr-scroll').scrollTop = 0;
}
const todo = entra => { lista(); charla(); jarvis(entra); };

/* ---------- Jarvis de muestra ---------- */
const OPCIONES = ['¿Cuál es el próximo paso?', '¿Qué falta?', 'Hacé la respuesta más corta'];
const mayuscula = t => t.replace(/^([¿¡]?)(.)/, (_, a, b) => a + b.toUpperCase());
// saca el saludo inicial («Julián, …», «Gracias, Laura.») sin tocar el resto
const sinSaludo = (t, nom) => mayuscula(t.replace(new RegExp(`^\\s*(?:(?:hola|buen día|perfecto|buenísimo|muy bien|qué bueno|gracias)[ ,]*)?${nom}\\s*[,.:]?\\s*`, 'i'), ''));
function acortar(t) {
  const o = t.trim().split(/(?<=[.?!])(?<!\b(?:Dr|Dra|Sr|Sra)\.)\s+/);
  if (o.length < 2) return t;
  const clave = o.find(x => x.includes('?')) || o.slice().sort((a, b) => b.length - a.length)[0];
  if (o.length === 2) return clave;
  return o.filter(x => x === o[0] || x === (clave === o[0] ? o[1] : clave)).join(' ');
}
const USTED = { mandame: 'envíeme', contame: 'cuénteme', decime: 'dígame', pasame: 'páseme', 'traé': 'traiga', 'tenés': 'tiene', tengas: 'tenga', 'querés': 'quiere', 'mandás': 'envía', 'decís': 'dice', 'estás': 'está', sos: 'es', 'trabajás': 'trabaja', 'vendés': 'vende', 'necesitás': 'necesita', 'seguís': 'sigue', 'podés': 'puede', puedas: 'pueda', empezaste: 'empezó', te: 'le', tu: 'su', tuyo: 'suyo', vos: 'usted', dale: 'de acuerdo' };
const deUsted = t => t.replace(/\p{L}+/gu, w => { const u = USTED[w.toLowerCase()]; return !u ? w : w[0] === w[0].toUpperCase() ? mayuscula(u) : u; });
function cambiar(q, nuevo, hecho, igual) {
  if (nuevo === q.sug) return { r: igual };
  q.antes = q.sug; q.sug = nuevo;
  return { r: hecho + ' Revisala antes de pasarla.', cambio: true };
}
function contestar(q, t) {
  const s = t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), nom = pila(q);
  if (/proximo|siguiente|que (hago|conviene|sigue)/.test(s)) return { r: sugerido(q).map(punto).join(' ') };
  if (/mas (corta|corto|breve)|acort/.test(s)) return cambiar(q, acortar(q.sug), 'Dejé la respuesta más corta.', 'Ya está corta: no le saco nada más.');
  if (/mas (calid|amable|cordial)/.test(s)) return cambiar(q, /gracias por escribir/i.test(q.sug) ? q.sug : `Hola ${nom}, gracias por escribir. ${sinSaludo(q.sug, nom)}`, 'La hice más cálida.', 'Ya tiene un saludo cálido.');
  if (/formal|de usted/.test(s)) return cambiar(q, /^Buen día/.test(q.sug) ? q.sug : `Buen día, ${nom}. ${mayuscula(deUsted(sinSaludo(q.sug, nom)))}`, 'La pasé a un tono formal, de usted.', 'Ya está en tono formal.');
  if (/\bfalta|que (necesit|le pido|pedir)/.test(s)) return { r: punto(`Para avanzar falta ${q.falta}`) };
  if (/precio|cuanto (sale|cuesta|cobr|es)|\bcuesta|honorar|presupuesto/.test(s)) return { r: `En esta charla no hay ningún precio confirmado. No conviene prometerle un número a ${nom}.` };
  if (/record|agend|cuando (le )?(escrib|contest|llam)/.test(s)) return { r: 'Yo dejaría el recordatorio para mañana a las 9:00. Tocá el botón «Mañana 9:00» si te sirve.' };
  if (/resum|que pas(o|a)\b|el caso|contame (de|que)/.test(s)) return { r: punto(q.paso) };
  return { r: 'No entendí eso. En esta muestra puedo ayudarte con esto:', opciones: true };
}
function pedir(t) {
  const lente = $.jarvis.querySelector('.tr-lente'); lente.classList.add('piensa');
  const k = n, i = est().sel;
  setTimeout(() => {
    const x = EST[k].per[i]; x.preguntas = [{ t, ...contestar(x, t) }];
    lente.classList.remove('piensa');
    if (k !== n || i !== est().sel) return;
    jarvis(); const sc = $.jarvis.querySelector('.tr-scroll'), r = sc.querySelector('.tr-respuestas');
    sc.scrollTop += r.getBoundingClientRect().bottom - sc.getBoundingClientRect().bottom + 12;
  }, 300);
}

/* ---------- acciones ---------- */
function elegir(i) {
  per().confirma = false; est().sel = i; todo(true);
  if (movil()) { irA('charla'); foco('con'); }
}
function solapa(k) {
  const E = est(); E.solapa = k;
  if (!movil() && !enSolapa(per(), k)) { const i = E.per.findIndex(q => enSolapa(q, k)); if (i >= 0) { E.sel = i; charla(); jarvis(true); } }
  lista();
}
function cerrarTodo() { if (!base && R.hidden) return; base = 0; hondo = 0; cerrar(); api.alVolver?.(); }
function volver() { if (base && window.Paso) window.Paso.hasta(base - 1); else cerrarTodo(); }

function clic(e) {
  const b = e.target.closest('button'); if (!b || !R.contains(b)) return;
  const d = b.dataset, q = per();
  if (d.sol) return solapa(d.sol);
  if (d.per) return elegir(+d.per);
  if (d.ir) {
    if (d.ir === 'jarvis') { irA('jarvis'); return foco('jt'); }
    return atras();
  }
  if (d.pide !== undefined) return pedir(OPCIONES[+d.pide]);
  if (d.rec !== undefined) {
    const c = CUANDO[+d.rec]; q.record = q.record === c ? null : c; jarvis(); lista();
    return avisar(q.record ? 'Recordatorio anotado: ' + c : 'Recordatorio quitado');
  }
  switch (d.acc) {
    case 'volver': return volver();
    case 'pasar':
      if (!q.sug.trim()) return;
      q.borrador = q.borrador.trim() && q.borrador !== q.sug ? q.borrador.replace(/\n*$/, '') + (q.borrador.includes(q.sug) ? '' : '\n' + q.sug) : q.sug;
      charla();
      if (movil() && R.dataset.vista === 'jarvis') atras('mensaje'); else foco('mensaje');
      return avisar('La respuesta está en el mensaje. Falta que la envíes.');
    case 'revertir': q.sug = q.antes; q.antes = null; q.preguntas = []; jarvis(); foco('sug'); return avisar('Volvió la respuesta anterior.');
    case 'derivar': q.confirma = true; jarvis(); return foco('si');
    case 'no': q.confirma = false; jarvis(); return foco('derivar');
    case 'si': q.confirma = false; q.derivado = true; publicar(n); jarvis(); lista(); charla(true); foco('deshacer'); return avisar('Derivación hecha. Podés deshacerla.');
    case 'deshacer': q.derivado = false; publicar(n); jarvis(); lista(); charla(); foco('derivar'); return avisar('Derivación deshecha.');
  }
}
function enviar(e) {
  e.preventDefault();
  const q = per();
  if (e.target.id === 'tr-form') {
    const t = q.borrador.trim(); if (!t) return foco('mensaje');
    const d = new Date();
    q.msj.push({ yo: true, t, h: d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0'), nuevo: true });
    q.hora = q.msj[q.msj.length - 1].h; q.borrador = ''; q.usada = q.sug;
    publicar(n); charla(); lista(); jarvis(); foco('mensaje'); avisar('Enviado en la muestra');
  } else {
    const t = q.pedido.trim(); if (!t) return foco('pedido');
    q.pedido = ''; e.target.querySelector('input').value = '';
    pedir(t);
  }
}
function escribe(e) {
  const t = e.target, q = per();
  if (t.id === 'tr-mensaje') q.borrador = t.value;
  if (t.id === 'tr-pedido') q.pedido = t.value;
  if (t.id === 'tr-sug') {
    q.sug = t.value; q.antes = null;
    $.jarvis.querySelector('[data-acc=pasar]').classList.toggle('tr-principal', !q.derivado && q.sug !== q.usada);
    $.jarvis.querySelector('[data-acc=revertir]')?.remove();
  }
}
function tecla(e) {
  e.stopPropagation(); // que la sala no reaccione a lo que se escribe acá
  const t = e.target;
  if (t.getAttribute('role') === 'tab') {
    const i = SOLAPAS.findIndex(s => s[0] === t.dataset.sol);
    const j = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1, Home: 0, End: 3 }[e.key];
    if (j !== undefined) { e.preventDefault(); const k = SOLAPAS[(j + 4) % 4][0]; solapa(k); foco('sol-' + k); return; }
  }
  if (t.id === 'tr-mensaje' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $.charla.querySelector('#tr-form').requestSubmit(); return; }
  if (e.key === 'Escape') {
    e.preventDefault();
    if (per().confirma) { per().confirma = false; jarvis(); return foco('derivar'); }
    if (movil() && R.dataset.vista !== 'lista') return atras();
    if (!/TEXTAREA|INPUT/.test(t.tagName)) volver();
  }
}

/* ---------- API ---------- */
function montar(nodo) {
  if (R) return;
  if (nodo && nodo.id === 'trabajo') R = nodo;
  else { R = document.createElement('div'); R.id = 'trabajo'; (nodo || document.body).appendChild(R); }
  R.hidden = true;
  R.innerHTML = `<div class="tr-fondo" aria-hidden="true"></div>
  <div class="tr-mesa">
    <header class="tr-barra"></header>
    <nav class="tr-lista" aria-label="Personas"></nav>
    <section class="tr-charla" aria-labelledby="tr-con"></section>
    <aside class="tr-jarvis" aria-label="Jarvis"></aside>
  </div>
  <p class="tr-sr" role="status" id="tr-aviso"></p>`;
  const s = q => R.querySelector(q);
  $ = { fondo: s('.tr-fondo'), barra: s('.tr-barra'), lista: s('.tr-lista'), charla: s('.tr-charla'), jarvis: s('.tr-jarvis'), aviso: s('#tr-aviso') };
  R.addEventListener('click', clic);
  R.addEventListener('submit', enviar);
  R.addEventListener('keydown', tecla);
  R.addEventListener('input', escribe);
  matchMedia(UNA).addEventListener('change', () => { if (!R.hidden) alFinal(); });
  for (const ev of ['keyup', 'wheel', 'pointerdown', 'pointermove', 'touchstart', 'touchmove']) R.addEventListener(ev, e => e.stopPropagation(), { passive: true });
  const T = materiales();
  R.style.setProperty('--tr-nogal', T.nogal);
  R.style.setProperty('--tr-papel', T.papel);
}
function abrir(i, op) {
  if (!R) montar(document.body);
  if (R.hidden) anterior = document.activeElement;
  n = i;
  const N = neg(), foto = op && op.foto;
  R.dataset.n = N.id;
  R.style.setProperty('--tr-tex', materiales()[N.id]);
  R.style.setProperty('--tr-tinta', N.tinta);
  $.fondo.style.backgroundImage = foto ? `url("${foto}")` : '';
  $.fondo.classList.toggle('foto', !!foto);
  $.barra.innerHTML = `<span class="tr-sello"><img src="${N.logo}" alt=""></span>
    <div><h1>${esc(N.nombre)}</h1><p>${esc(N.rubro)} · Datos de muestra</p></div>
    <button type="button" class="tr-bt tr-volver" data-acc="volver" data-f="volver" aria-label="Volver a la sala"><span aria-hidden="true">‹</span> <span class="tr-largo">Volver a la sala</span><span class="tr-corto">Sala</span></button>`;
  $.lista.innerHTML = $.charla.innerHTML = $.jarvis.innerHTML = '';
  vista('lista'); hondo = 0;
  R.hidden = false;
  if (!base && window.Paso) base = window.Paso.abrir(cerrarTodo);
  const g = op && SOLAPAS.find(x => x[1] === op.grupo);
  if (g) { // la sala puede pedir que se entre directo a un grupo
    const E = est(); E.solapa = g[0];
    if (!enSolapa(per(), g[0])) { const j = E.per.findIndex(q => enSolapa(q, g[0])); if (j >= 0) E.sel = j; }
  }
  todo(true);
  R.classList.remove('abre'); void R.offsetWidth; R.classList.add('abre');
  foco('per-' + est().sel);
  if (!R.contains(document.activeElement)) foco('sol-' + est().solapa);
}
function cerrar() {
  if (!R || R.hidden) return;
  R.hidden = true;
  if (anterior && anterior.isConnected && anterior.focus) anterior.focus();
}
const api = { montar, abrir, cerrar, alVolver: null, alCambiar: null };
window.Trabajo = api;
window.DATOS.negocios.forEach((_, k) => publicar(k));
})();
