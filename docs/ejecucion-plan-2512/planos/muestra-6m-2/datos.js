// Datos inventados para la muestra. Ninguna persona ni cifra es real.
// gente: [nombre, motivo corto, cuánto espera ('' = no espera), último mensaje, hora, qué pasó, próximo paso, por qué, respuesta preparada, más de 24 h]
const NEG={
 vita:{id:'juridico',nom:'Estudio Jurídico VITA',corto:'VITA',rubro:'Civil y Penal',tinta:'#e2bd78',fondo:'#1b2c4d',a:'a un abogado',pros:['Dra. Paula S.','Dr. Martín L.'],cita:'llamada',
  sem:[3,5,4,7,6,2,0],ant:[2,4,4,5,5,1,1],
  gente:[
   ['Ana P.','Civil · Accidente de tránsito','3 h','Ya tengo la denuncia y las fotos. ¿Qué más hace falta?','11:05','Chocó con la moto la semana pasada. Tiene la denuncia y las fotos del lugar.','Pedirle la patente del otro auto','Con la patente se ubica la aseguradora sin depender del otro conductor.','Hola, Ana. Con eso ya podemos empezar. ¿Me pasás la patente del otro auto? Así lo revisa una abogada hoy.'],
   ['Marcos R.','Penal · Pidió una persona','2 h','Es urgente, prefiero hablar con alguien.','12:10','No quiso contarle el tema al asistente. Pidió hablar con una persona.','Llamarlo ahora','Lo pidió dos veces y es Penal: no conviene resolverlo por escrito.','Hola, Marcos. Soy del estudio. ¿Te puedo llamar en los próximos diez minutos?'],
   ['Lucía G.','Civil · Sucesión','55 min','¿Atienden también en La Plata?','13:12','Quiere iniciar la sucesión de su papá. Vive en La Plata. Tiene un llamado hoy a las 15:30.','Confirmarle que sí y pedir los papeles','Es la única duda que la frena.','Sí, Lucía, atendemos en La Plata. ¿Tenés a mano la partida de defunción y el título de la casa?'],
   ['Diego S.','Civil · Despido','26 h','Dale, mandame los requisitos.','Ayer','Lo despidieron este mes. Quedó en mandar el telegrama.','Reabrir con el saludo','Pasaron más de 24 horas: WhatsApp solo deja una plantilla aprobada.','',1],
   ['Norma T.','Civil · Alquiler','','Perfecto, quedo atenta.','10:22','Le explicamos cómo reclamar el depósito. Va a buscar el contrato.','Esperar hasta mañana','Quedó en avisar ella. Escribirle hoy la apura sin motivo.','Hola, Norma. ¿Pudiste encontrar el contrato?'],
   ['Julián F.','Civil · Sucesión','','Gracias, lo consulto con mi hermana.','Ayer','Tiene que ponerse de acuerdo con la hermana.','Retomar el lunes','Pidió unos días para hablarlo.','Hola, Julián. ¿Pudieron hablarlo con tu hermana?'],
   ['Carla M.','Penal · Consulta','','Ok, espero el llamado.','Ayer','Tiene un llamado agendado para mañana.','Nada por ahora','El llamado ya está en la agenda.','Hola, Carla. Te confirmo el llamado de mañana.']],
  chat:['Hola, tuve un accidente con la moto la semana pasada y quiero saber si puedo reclamar.','Hola, Ana. Lamento lo que pasó. ¿Tenés la denuncia y fotos del lugar?'],
  dec:[['3 respuestas del asistente','Preguntas sobre honorarios','Aprobar','Rechazar','Aprobadas','Rechazadas'],['40 contactos para la campaña','La campaña sigue pausada','Sumar','No sumar','Sumados','Sin sumar'],['El aviso, a las 10 y no a las 9','Aviso de la mañana','Cambiar','Dejar igual','Cambiado','Queda igual']],
  cit:[['15:30','Llamado con Lucía G.','Civil'],['Mañana','Llamado con Carla M.','Penal']]},
 mkt:{id:'marketing',nom:'Kocos Marketing',corto:'Marketing',rubro:'Agencia de marketing',tinta:'#ff8a4c',fondo:'#23211f',a:'al equipo',pros:['Lucía F.','Bruno T.'],
  sem:[2,3,6,4,8,3,1],ant:[1,3,4,4,5,2,0],
  gente:[
   ['Pablo V.','Gimnasio · Pidió precio','1 h','¿Cuánto sale por mes manejar las redes?','13:02','Tiene un gimnasio en Quilmes y publica él cuando puede.','Proponerle una llamada corta','El precio depende de cuántas piezas quiera; en diez minutos queda claro.','Hola, Pablo. Depende de cuántas piezas por semana. ¿Te muestro dos opciones en una llamada hoy a las 16?'],
   ['Romina C.','Pastelería · Quiere una web','40 min','Me interesa la página con turnos.','13:25','Vende tortas por encargo y quiere que le reserven solas.','Mandarle el presupuesto','Ya vio los ejemplos y eligió uno.','¡Genial, Romina! Te preparo el presupuesto de la página con turnos. ¿Querés cobrar la seña por ahí?'],
   ['Hernán D.','Ferretería · Campañas','27 h','¿Trabajan con negocios chicos?','Ayer','Preguntó si trabajamos con negocios chicos.','Reabrir con el saludo','Pasaron más de 24 horas: WhatsApp solo deja una plantilla aprobada.','',1],
   ['Sofía L.','Estética · Redes','','Buenísimo, lo miro y te digo.','11:40','Recibió dos ejemplos de su rubro.','Esperar hasta mañana','Quedó en mirarlos hoy.','Hola, Sofía. ¿Pudiste ver los ejemplos?'],
   ['Tomás B.','Inmobiliaria · Web','','Pasame ejemplos, por favor.','10:15','El asistente ya le mandó tres ejemplos.','Nada por ahora','Los recibió hace un rato.','Hola, Tomás. ¿Cuál te gustó más?'],
   ['Gisela A.','Vivero · Redes','','Lo charlo con mi socio.','Ayer','Decide con el socio.','Retomar el lunes','Pidió unos días.','Hola, Gisela. ¿Lo hablaste con tu socio?'],
   ['Ramiro O.','Taller · Campañas','','Gracias por la info.','Ayer','Pidió información y no siguió.','Preguntarle qué le faltó','Leyó todo y no contestó.','Hola, Ramiro. ¿Te quedó alguna duda?']],
  chat:['Hola, tengo un gimnasio y quiero que alguien me maneje las redes.','¡Hola, Pablo! ¿Hoy publicás vos o ya trabajás con alguien?'],
  dec:[['Presupuesto de Romina C.','Página con turnos','Aprobar','Rechazar','Aprobado','Rechazado'],['2 piezas del martes','Quedan en borrador hasta tu sí','Aprobar','Rechazar','Aprobadas','Rechazadas']],
  cit:[['17:30','Reunión con Lucía F.','Piezas del martes']]},
 comp:{id:'coberturas_medicas',nom:'Compara Tu Obra Social',corto:'Compara',rubro:'Coberturas médicas',tinta:'#83dcae',fondo:'#123a30',a:'a un asesor',pros:['Mónica R.','Sergio P.'],
  sem:[4,6,5,8,7,3,2],ant:[3,5,6,6,5,2,1],
  gente:[
   ['Verónica N.','Pidió comparar planes','2 h','¿Me podés mostrar las diferencias entre los dos?','12:01','Quiere comparar dos planes para su familia. Vive en Morón.','Mandarle la comparación','Ya eligió los dos planes: solo le falta verlos lado a lado.','Hola, Verónica. Te armé los dos planes, uno al lado del otro. ¿Te los explico por acá o preferís un llamado?'],
   ['Esteban Q.','Pidió una persona','1 h','Quiero hablar con alguien.','13:00','Pidió hablar con una persona.','Llamarlo','Lo pidió él.','Hola, Esteban. Soy del equipo. ¿Te puedo llamar ahora?'],
   ['Mirta J.','Contestó la propuesta','28 h','Me parece bien.','Ayer','Aceptó la propuesta. Tiene un llamado hoy a las 15.','Reabrir con el saludo','Pasaron más de 24 horas: WhatsApp solo deja una plantilla aprobada.','',1],
   ['Leandro K.','Comparación enviada','','Gracias, la miro.','11:20','Tiene la comparación desde la mañana.','Esperar hasta mañana','Quedó en mirarla.','Hola, Leandro. ¿Pudiste mirar la comparación?'],
   ['Silvina E.','Comparación enviada','','Recibido.','10:48','Tiene la comparación.','Esperar hasta mañana','La recibió hoy.','Hola, Silvina. ¿Te quedó alguna duda?'],
   ['Oscar W.','Lo piensa hasta el lunes','','Te aviso el lunes.','Ayer','Pidió tiempo hasta el lunes.','Retomar el lunes','Lo dijo él.','Hola, Oscar. ¿Pudiste pensarlo?'],
   ['Paula I.','Dejó sus datos','','Listo, ahí van.','Ayer','Completó sus datos.','Preparar la comparación','Ya está todo.','Hola, Paula. Estoy armando tu comparación.']],
  chat:['Hola, quiero comparar dos planes para mi familia.','¡Hola, Verónica! Te ayudo. ¿En qué zona se atienden?'],
  dec:[['4 respuestas del asistente','Preguntas sobre zonas de atención','Aprobar','Rechazar','Aprobadas','Rechazadas'],['Cartilla nueva de un plan','Cambió un dato','Usar','No usar','En uso','Sin usar'],['25 contactos para la campaña','La campaña sigue pausada','Sumar','No sumar','Sumados','Sin sumar']],
  cit:[['15:00','Llamado con Mirta J.','Propuesta'],['18:00','Reunión con Mónica R.','Casos']]},
 auto:{id:'agencia_0km',nom:'Automotores Kocos',corto:'Automotores',rubro:'Autos 0 km',tinta:'#c9d6e2',fondo:'#2b3036',a:'a un vendedor',pros:['Hugo M.','Carolina V.'],
  sem:[1,2,3,3,5,4,1],ant:[1,1,2,3,3,3,0],
  gente:[
   ['Federico Z.','SUV · Entrega un usado','45 min','Tengo un usado modelo 2019 para entregar.','13:15','Busca una SUV 0 km y entrega un usado 2019.','Pedirle fotos y kilómetros','Sin eso no se puede tasar el usado.','Hola, Federico. Perfecto, lo tomamos. ¿Me pasás modelo, kilómetros y unas fotos?'],
   ['Mariela H.','Sedán · Pidió cuotas','25 h','¿La cuota queda fija?','Ayer','Preguntó si la cuota queda fija.','Reabrir con el saludo','Pasaron más de 24 horas: WhatsApp solo deja una plantilla aprobada.','',1],
   ['Gustavo Y.','Pickup · Contado','','Paso el sábado a la mañana.','11:58','Viene el sábado a las 10.','Nada por ahora','La visita ya está en la agenda.','Hola, Gustavo. Te esperamos el sábado a las 10.'],
   ['Noelia U.','SUV · Financiado','','Lo veo con mi marido y aviso.','10:30','Lo está hablando en su casa.','Retomar el lunes','Pidió unos días.','Hola, Noelia. ¿Pudieron verlo?'],
   ['Iván C.','Hatch · Plan de ahorro','','Gracias, muy claro.','Ayer','Entendió cómo funciona el plan.','Preguntarle si avanza','No tiene dudas pendientes.','Hola, Iván. ¿Querés que reservemos?'],
   ['Beatriz M.','Sedán · Contado','','¿Qué colores hay?','Ayer','El asistente le mandó los colores.','Esperar hasta mañana','Los recibió anoche.','Hola, Beatriz. ¿Cuál te gustó?'],
   ['Raúl E.','Utilitario · Financiado','','Lo pienso.','Ayer','Lo está pensando.','Retomar el lunes','Pidió tiempo.','Hola, Raúl. ¿Pudiste pensarlo?']],
  chat:['Buenas, estoy buscando una SUV 0 km.','¡Hola, Federico! ¿Pensás pagarla de contado, financiarla o entregar un usado?'],
  dec:[['2 respuestas del asistente','Entrega de usados','Aprobar','Rechazar','Aprobadas','Rechazadas'],['Lista de precios de este mes','Llegó la nueva','Usar','No usar','En uso','Sin usar']],
  cit:[['Sáb 10 h','Visita de Gustavo Y.','Pickup'],['Lun 11 h','Llamado con Noelia U.','SUV']]}};
const ORDEN=['vita','mkt','comp','auto'];
// Lo que muestran los monitores de la sala: las mismas cuentas que la bandeja.
window.DATOS={negocios:ORDEN.map(k=>{const d=NEG[k],s=a=>a.reduce((x,y)=>x+y);return{id:d.id,nombre:d.nom,corto:d.corto,rubro:d.rubro,tinta:d.tinta,fondo:d.fondo,captados:3,esperan:d.gente.filter(g=>g[2]).length,seguimiento:3,semana:{escribieron:s(d.sem)*4,captados:s(d.sem)},dias:d.sem.slice(),logo:window.LOGOS[d.id]}})};
