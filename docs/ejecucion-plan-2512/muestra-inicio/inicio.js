// Interfaz del inicio: puerta, saludo, escritorios, ficha del negocio y Jarvis.
(()=>{
const el=id=>document.getElementById(id),N=DATOS.negocios,cuerpo=document.body;
const plural=(n,a,b)=>n===1?a:b,suma=f=>N.reduce((s,n)=>s+f(n),0);
let total=0,primero=N[0];
let sala=null,elegido=-1,lista=false,turno=0;
const crear=(t,txt,p,c)=>{const e=document.createElement(t);if(txt!=null)e.textContent=txt;if(c)e.className=c;p?.append(e);return e};
const mostrar=(e,si)=>{if(si&&e.hidden){e.hidden=false;e.classList.remove('entra');void e.offsetWidth;e.classList.add('entra')}else if(!si)e.hidden=true};

// Veta de nogal, dibujada una vez para las piezas de madera.
{const c=document.createElement('canvas');c.width=420;c.height=420;const g=c.getContext('2d');g.fillStyle='#808080';g.fillRect(0,0,420,420);
 let s=7;const r=()=>((s=Math.imul(s,1664525)+1013904223>>>0)/4294967296);
 for(let i=0;i<230;i++){const y=r()*440-10,a=3+r()*7,f=r()*6;g.strokeStyle=r()<.5?`rgba(0,0,0,${.05+r()*.2})`:`rgba(255,235,205,${.03+r()*.14})`;g.lineWidth=.5+r()*2;g.beginPath();
  for(let x=0;x<=420;x+=14)g.lineTo(x,y+a*Math.sin(x/420*6.283+f)+2*Math.sin(x/420*18.85+f*2));g.stroke()}
 document.documentElement.style.setProperty('--veta',`url(${c.toDataURL('image/png')})`)}

const reloj=()=>{const d=new Date();el('reloj').textContent=d.toLocaleDateString('es-AR',{weekday:'long',day:'numeric',month:'long'})+', '+d.toLocaleTimeString('es-AR',{hour:'2-digit',minute:'2-digit',hour12:false})};
reloj();setInterval(reloj,1000);el('cabeza').inert=el('puerta').inert=true;
const paredHoy=()=>{reloj();window.Pared?.hoy()};
const h=new Date().getHours(),hola=h<6||h>=20?'Buenas noches':h<13?'Buen día':'Buenas tardes';
document.querySelector('#puerta h1').textContent=hola;
// Las cifras salen de los chats y cambian cuando respondés o derivás.
function cifras(){
 total=suma(n=>n.esperan);primero=[...N].sort((a,b)=>b.esperan-a.esperan)[0];
 el('saludo-t').textContent=total?`${total} ${plural(total,'persona espera','personas esperan')} tu respuesta`:'Nadie espera tu respuesta';
 el('saludo-p').textContent=total?`${hola}. Empezá por ${primero.corto}: ahí ${plural(primero.esperan,'espera','esperan')} ${primero.esperan}.`:`${hola}. Quedaste al día.`;
 N.forEach((n,i)=>{const e=n.esperan,b=el('puesto-'+i);if(!b)return;b.lastChild.textContent=`${e} ${plural(e,'espera','esperan')}`;
  b.setAttribute('aria-label',`${n.nombre}: ${e} ${plural(e,'persona espera','personas esperan')} respuesta`);
  document.querySelectorAll('#lista li button')[i].setAttribute('aria-label',`Abrir ${n.nombre}. ${e} ${plural(e,'espera','esperan')} respuesta, ${n.captados} ${plural(n.captados,'captado','captados')} sin derivar.`)})}

// Puerta
let marcados=0;const puntos=[...Array(6)].map(()=>crear('i',null,el('puntos')));
function marcar(){if(marcados>=6||!sala)return;puntos[marcados++].className='si';el('puerta-voz').textContent=`${marcados} de 6`;sala.luz(marcados*.018);if(marcados===6)setTimeout(entrar,220)}
function borrar(){if(marcados&&marcados<6){puntos[--marcados].className='';el('puerta-voz').textContent=`${marcados} de 6`}}
['1','2','3','4','5','6','7','8','9','Borrar','0'].forEach(t=>{const b=crear('button',t,el('teclas'),t.length>1?'txt':'');b.type='button';b.onclick=t==='Borrar'?borrar:marcar});
const directo=crear('button','Entrar',el('teclas'),'txt fuerte');directo.type='button';directo.onclick=()=>{if(!sala)return;puntos.forEach(p=>p.className='si');marcados=6;entrar()};
el('puerta').onsubmit=e=>e.preventDefault();
addEventListener('keydown',e=>{if(!el('puerta').hidden){if(/^\d$/.test(e.key))marcar();else if(e.key==='Backspace')borrar();return}
 if(e.key==='Escape'&&el('trabajo').hidden)Paso.volver()});
async function entrar(){
 if(!sala||el('puerta').hidden)return;el('puerta').hidden=true;cuerpo.classList.remove('cerrada');
 sala.luz(1);await sala.ir(sala.vista.general,2600);
 inicio();el(lista?'lista-t':'saludo-t').focus({preventScroll:true})}
function inicio(){mostrar(el('saludo'),!lista);mostrar(el('puestos'),!lista);mostrar(el('lista'),lista);mostrar(el('jarvis'),true);sala?.correr(0)}

// Escritorios
N.forEach((n,i)=>{
 const caja=crear('div',null,el('puestos')),b=crear('button',null,caja);b.style.setProperty('--t',n.tinta);b.dataset.n=n.id;b.id='puesto-'+i;
 const im=crear('img',null,b);im.src=n.logo;im.alt='';crear('b',n.corto,b);crear('span','',b);
 b.onclick=()=>elegir(i);b.onpointerenter=b.onfocus=()=>{window.Puesto?.dibujar(i,true);sala?.repintar()};b.onpointerleave=b.onblur=()=>{window.Puesto?.dibujar(i,false);sala?.repintar()};
 const v=crear('button',null,crear('li',null,document.querySelector('#lista ul')));v.append(document.createElement('canvas'));crear('span','Abrir '+n.corto,v);v.onclick=()=>abrir(i,'Prioritarios')});
cifras();
// La lista muestra las mismas pantallas de los escritorios, como si estuvieran colgadas.
let pantallas=null;
function pintarLista(mats=pantallas){pantallas=mats;if(mats)document.querySelectorAll('#lista canvas').forEach((c,i)=>{const o=mats[i+1].map.image;c.width=o.width;c.height=o.height;c.getContext('2d').drawImage(o,0,0)})}
function elegir(i){
 if(elegido>=0)return;elegido=i;Paso.abrir(volver);const n=N[i];el('saludo').hidden=el('puestos').hidden=el('jarvis').hidden=true;
 const a=el('negocio');a.style.setProperty('--t',n.tinta);a.dataset.n=n.id;el('neg-logo').src=n.logo;el('neg-t').textContent=n.nombre;el('neg-r').textContent=n.esperan?'Entrá directo a lo que está pendiente.':'Acá estás al día.';
 el('neg-lista').textContent='';
 [[n.esperan,plural(n.esperan,'espera respuesta','esperan respuesta'),'Prioritarios'],[n.captados,plural(n.captados,'captado sin derivar','captados sin derivar'),'Captados'],[n.seguimiento,'en seguimiento','Seguimiento']].forEach(([v,t,g])=>{
  const b=crear('button',null,crear('li',null,el('neg-lista')));crear('b',v,b);crear('span',t,b);b.onclick=()=>abrir(i,g)});
 el('neg-ir').textContent='Entrar a '+n.corto;el('neg-ir').onclick=()=>abrir(i);
 const angosto=innerWidth<=760||innerWidth<=innerHeight;sala.correr(angosto?0:.13,angosto?.24:0);
 mostrar(a,true);el('neg-ir').focus({preventScroll:true});sala.ir(()=>sala.vista.puesto(i),1500)}
function volver(){const i=elegido;elegido=-1;el('negocio').hidden=true;inicio();sala.ir(sala.vista.general,1300);el('puesto-'+i)?.focus({preventScroll:true})}
el('neg-x').onclick=()=>Paso.volver();

// Paso a los chats de un negocio
let ultimo=0;
async function abrir(i,grupo){ultimo=i;turno++;const foto=sala&&!lista?sala.foto():null;el('mundo').inert=true;sala?.pausar(true);el('trabajo').hidden=false;Trabajo.abrir(i,{foto,grupo})}
Trabajo.montar(el('trabajo'));
Trabajo.alVolver=()=>{el('trabajo').hidden=true;el('mundo').inert=false;sala?.pausar(lista&&el('puerta').hidden);
 // Siempre se vuelve a la sala, con el foco en el negocio del que venías.
 if(!Paso.cuantos)inicio();else Paso.hasta(0);
 setTimeout(()=>{if(document.activeElement===cuerpo)(lista?document.querySelectorAll('#lista li button')[ultimo]:el('puesto-'+ultimo))?.focus({preventScroll:true})},120)};
Trabajo.alCambiar=i=>{cifras();window.Puesto?.dibujar(i,false);pintarLista();if(el('jv-dice').hidden)paredHoy();sala?.repintar()};

// Jarvis: piensa, contesta en la pared y deja una acción. En la muestra las respuestas están escritas.
const dato=(k,f)=>N.map((n,i)=>({negocio:i,etiqueta:n.corto,valor:f(n)})).sort((a,b)=>b.valor-a.valor);
const IDEAS=[
 {t:'¿Quién espera respuesta?',c:'¿Quién espera?',si:/esper|pendient|atrasad|sin responder|a qui[eé]n|(respond|contest|escrib)\S* primero/i,r:()=>({titulo:'Esperan respuesta',filas:dato(0,n=>n.esperan),nota:'Primero '+primero.corto,
  dice:`${total===1?'Hay 1 persona esperando':`Hay ${total} personas esperando`} y ${primero.esperan} ${plural(primero.esperan,'es','son')} de ${primero.corto}. Abrí su lista y las tenés a todas en Prioritarios.`,accion:['Abrir '+primero.corto,()=>abrir(N.indexOf(primero),'Prioritarios')]})},
 {t:'¿Cómo viene la semana?',c:'¿Y la semana?',si:/semana|c[oó]mo (viene|vamos|va)|resum|resultad/i,r:txt=>({titulo:/captad/i.test(txt)?'Captados esta semana':'Escribieron esta semana',filas:dato(0,n=>/captad/i.test(txt)?n.semana.captados:n.semana.escribieron),nota:N.reduce((s,n)=>s+n.semana.captados,0)+' captados en total',
  dice:`Escribieron ${N.reduce((s,n)=>s+n.semana.escribieron,0)} personas y quedaron ${N.reduce((s,n)=>s+n.semana.captados,0)} captadas. Donde más gente espera es en ${primero.corto}.`,accion:['Ver los que esperan',()=>pedir(IDEAS[0].t)]})},
 {t:'¿Qué falta derivar?',c:'¿Qué derivo?',si:/deriv|captad|profesional/i,r:()=>({titulo:'Captados sin derivar',filas:dato(0,n=>n.captados),nota:'Derivás vos, con un toque',
  dice:`Hay ${N.reduce((s,n)=>s+n.captados,0)} captados sin derivar. Te preparo el mensaje para cada profesional; lo revisás y lo mandás vos.`,accion:['Revisar los de VITA',()=>abrir(0,'Captados')]})}];
IDEAS.forEach(x=>{const b=crear('button',null,el('jv-ideas'));crear('span',x.t,b,'largo');crear('span',x.c,b,'breve');b.setAttribute('aria-label',x.t);b.onclick=()=>pedir(x.t)});
// En la muestra Jarvis solo consulta: un pedido de hacer algo no se contesta con una cifra.
const HACER=/\b(borr|elimin|mand[aá]|envi[aá]|pausa|paus[aá]|cambi[aá]|cre[aá]|lanz|public)/i;
const espera=ms=>new Promise(r=>setTimeout(r,ms));
let pensando=false;
async function pedir(txt){
 const yo=++turno;if(el('jv-dice').hidden)Paso.abrir(callar);el('jv-campo').value='';el('saludo').hidden=el('puestos').hidden=true;
 const caja=el('jv-dice'),p=caja.firstChild,b=caja.lastChild;b.textContent='';p.textContent='Lo estoy mirando.';mostrar(caja,true);el('jv-ideas').hidden=true;
 cuerpo.classList.add('pensando');pensando=true;sala?.pensar(true);if(!lista)sala?.correr(0,innerHeight<720?.15:.1);
 await Promise.all([lista?0:sala?.ir(sala.vista.pared,1500),espera(1300)]);if(yo!==turno)return;
 pensando=false;cuerpo.classList.remove('pensando');sala?.pensar(false);
 const idea=HACER.test(txt)?null:[IDEAS[1],IDEAS[2],IDEAS[0]].find(x=>x.si.test(txt));
 if(idea){const r=idea.r(txt);window.Pared?.respuesta(r);p.textContent=r.dice;const a=crear('button',r.accion[0],b,'fuerte');a.onclick=r.accion[1]}
 else{paredHoy();p.textContent='Eso no te lo puedo contestar en esta muestra: tengo escritas tres respuestas. Probá con una de estas:';IDEAS.forEach(x=>{crear('button',x.t,b).onclick=()=>pedir(x.t)})}
 sala?.repintar();crear('button','Volver a la sala',b).onclick=()=>{Paso.volver();el('jv-campo').focus()};
 if(document.activeElement===cuerpo)b.firstChild.focus({preventScroll:true})}
function callar(){turno++;const habia=!el('jv-dice').hidden;el('jv-dice').hidden=true;el('jv-ideas').hidden=false;pensando=false;cuerpo.classList.remove('pensando');sala?.pensar(false);
 if(habia&&elegido<0){paredHoy();if(!el('trabajo').hidden)return;inicio();if(!lista)sala?.ir(sala.vista.general,1300)}}
el('jv-form').onsubmit=e=>{e.preventDefault();const t=el('jv-campo').value.trim();if(t)pedir(t);else el('jv-campo').focus()};

// Sin 3D y sin movimiento: a elección, y se recuerda.
const guardar=(k,v)=>{try{localStorage.setItem(k,v?1:'')}catch{}},leer=k=>{try{return!!localStorage.getItem(k)}catch{return false}};
function ponerLista(v,sinGuardar){lista=v;el('ver-lista').setAttribute('aria-pressed',v);cuerpo.classList.toggle('en-lista',v);if(!sinGuardar)guardar('inicio-lista',v);
 if(el('puerta').hidden&&el('trabajo').hidden){Paso.hasta(0);if(elegido<0)inicio();if(!v)sala?.ir(sala.vista.general,900)}sala?.pausar(v&&el('puerta').hidden)}
el('ver-lista').onclick=()=>ponerLista(!lista);
let quieto=leer('inicio-quieto')||matchMedia('(prefers-reduced-motion: reduce)').matches;
function ponerQuieto(v){quieto=v;el('quieto').setAttribute('aria-pressed',v);cuerpo.classList.toggle('sin-mov',v);sala?.quieto(v)}
el('quieto').onclick=()=>{ponerQuieto(!quieto);guardar('inicio-quieto',quieto)};

// Carga por partes, para que se vea avanzar.
const parte=src=>new Promise((ok,mal)=>{const s=document.createElement('script');s.src=src;s.onload=ok;s.onerror=()=>mal(Error(src));document.body.append(s)});
const respiro=()=>new Promise(r=>requestAnimationFrame(()=>setTimeout(r,0)));
// El aviso de Jarvis cambia de alto: la lista se acomoda arriba.
new ResizeObserver(()=>el('mundo').style.setProperty('--jv',el('jarvis').offsetHeight+'px')).observe(el('jarvis'));
ponerQuieto(quieto);
(async()=>{
 const paso=async(n,t)=>{el('carga-b').value=n;el('carga-t').textContent=t;await respiro()};
 try{
  await paso(1,'Preparando la sala');
  window.LOGOS_IMG=await Promise.all(N.map(async n=>{const i=new Image();i.src=n.logo;await i.decode();return i}));
  await Promise.race([Promise.all(['500 40px "Inter Tight"','700 40px "Inter Tight"'].map(f=>document.fonts.load(f))),espera(2500)]).catch(()=>{});
  await parte('sala/three.js');await paso(3,'Armando los escritorios');
  let error='';const oir=e=>{error=error||e.message};addEventListener('error',oir);
  await parte('sala/escena.js');await paso(5,'Encendiendo la ciudad');
  await parte('sala/exterior.js');await paso(6,'Poniendo madera, telas y luz');
  await parte('sala/interior.js');await parte('sala.js');
  await parte('sala/arranque.js');await paso(7,'Últimos detalles');
  removeEventListener('error',oir);if(error||!window.SALA)throw Error(error||'sin sala');
  sala=window.SALA;sala.anclas.push(...document.querySelectorAll('#puestos>div'));sala.luz(0,true);
  const ponerHora=()=>{const d=new Date();sala.ponerHora(window.HORA_PRUEBA??d.getHours()+d.getMinutes()/60)};ponerHora();setInterval(ponerHora,600000);
  sala.cadaCuadro(t=>{if(pensando)window.Pared?.pensando(t)});
  paredHoy();setInterval(()=>{if(el('jv-dice').hidden){paredHoy();sala.repintar()}},15000);
  // Si la placa de video corta el 3D, se sigue en la lista.
  el('stage').addEventListener('webglcontextlost',()=>{el('ver-lista').hidden=true;if(el('puerta').hidden)ponerLista(true,true);else{lista=true;el('puerta').hidden=true;cuerpo.classList.remove('cerrada');cuerpo.classList.add('en-lista');inicio()}el('aviso').textContent='Se cortó el 3D: seguís en la lista. Datos inventados.'});
  pintarLista(charts);ponerQuieto(quieto);if(leer('inicio-lista'))ponerLista(true);
  await respiro();await respiro();el('carga').classList.add('fuera');el('cabeza').inert=el('puerta').inert=false;
 }catch(e){
  console.warn('Sin 3D:',e);sala=null;el('cabeza').inert=false;el('carga').hidden=true;el('stage').hidden=true;el('puerta').hidden=true;el('ver-lista').hidden=true;cuerpo.classList.remove('cerrada');cuerpo.classList.add('en-lista');lista=true;
  try{const lz=(w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);return{image:c}};const mats=window.pantallas({T:{CanvasTexture:function(c){this.image=c},MeshBasicMaterial:function(o){Object.assign(this,o)}},tex:lz,unlit:(_,o)=>o});pintarLista(mats);setTimeout(()=>pintarLista(mats),2500)}catch(x){console.warn(x)}
  el('aviso').textContent='Este equipo no abre 3D: usás la lista. Datos inventados.';inicio();el('lista-t').focus()}
 window.LISTA_PRUEBA=true;
})();
})();
