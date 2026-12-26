(()=>{
const q=(s,r=document)=>r.querySelector(s),P=q('#panel'),esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const memo={get(k){try{return JSON.parse(localStorage.getItem('m6b-'+k))}catch(e){return null}},set(k,v){try{localStorage.setItem('m6b-'+k,JSON.stringify(v))}catch(e){}}};
const reducido=matchMedia('(prefers-reduced-motion: reduce)'),angosto=matchMedia('(max-width:900px)');
const DIAS=['L','M','M','J','V','S','D'],CUANDO=['Hoy 18:00','Mañana 9:00','Lunes 9:00'];
const I=Object.fromEntries(Object.entries({
 inicio:'M3 11l9-7 9 7v9H3zM10 20v-6h4v6',conv:'M4 5h16v11H9l-5 4z',contactos:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',camp:'M4 10v4l3 1 9 4V5L7 9zM19 9v6',agenda:'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',result:'M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6',oficina:'M4 20V6l8-3 8 3v14M9 20v-5h6v5M9 10h.01M15 10h.01',salud:'M3 12h4l3-7 4 14 3-7h4',mas:'M5 12h.01M12 12h.01M19 12h.01',
 si:'M5 13l4 4L19 7',no:'M6 6l12 12M18 6L6 18',volver:'M15 5l-7 7 7 7',buscar:'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM16 16l5 5',sale:'M7 17L17 7M9 7h8v8',entra:'M17 7L7 17M15 17H7V9',clip:'M20.5 11.5l-8.1 8.1a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4l7.8-7.8',ajuste:'M4 7h10M18 7h2M4 17h2M10 17h10M16 5v4M8 15v4'
}).map(([k,d])=>[k,`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`]));
const JV='<svg class="j" viewBox="0 0 40 40" aria-hidden="true"><path d="M6 32V20a14 14 0 0 1 28 0v12M13 32V20a7 7 0 0 1 14 0v12M20 19v13"/></svg>';

/* ---------- materiales: los mismos del Inicio aprobado, dibujados una vez; con «c», la versión clara del día ---------- */
(()=>{let s=7;const az=()=>(s=(s*16807)%2147483647)/2147483647,lz=a=>`rgba(255,244,225,${a})`,so=a=>`rgba(0,0,0,${a})`;
 const L=(n,w,h,f)=>{const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);document.documentElement.style.setProperty('--'+n,`url(${c.toDataURL()})`)};
 const grano=(g,w,h,n,a)=>{for(let i=0;i<n;i++){g.fillStyle=az()>.5?lz(az()*a):so(az()*a*2);g.fillRect(az()*w,az()*h,1.2,1.2)}};
 L('cuero',220,220,(g,w,h)=>{for(let i=0;i<900;i++){const x=az()*w,y=az()*h,r=1.6+az()*2.8;for(const [dx,dy] of [[0,0],[-w,0],[0,-h],[-w,-h]]){g.lineWidth=1;g.strokeStyle=so(.34);g.beginPath();g.arc(x+dx,y+dy,r,-.2,2);g.stroke();g.strokeStyle=lz(.09);g.beginPath();g.arc(x+dx,y+dy,r,3,5);g.stroke()}}grano(g,w,h,2500,.07)});
 for(const [c,a,b] of [['',.55,.13],['c',.09,.5]]){
  L('imprenta'+c,14,14,g=>{for(const [x,y] of [[3.5,3.5],[10.5,10.5]]){g.fillStyle=so(a);g.beginPath();g.arc(x+.8,y+.8,c?1.7:2.5,0,7);g.fill();if(!c){g.fillStyle=lz(b);g.beginPath();g.arc(x,y,2.3,0,7);g.fill()}}});
  L('tejido'+c,64,64,(g,w,h)=>{for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8){const v=((x+y)/8)%2;for(let k=1;k<8;k+=3){g.fillStyle=c?'rgba(255,255,255,.4)':lz(.11);v?g.fillRect(x,y+k,7,1):g.fillRect(x+k,y,1,7);g.fillStyle=so(c?.055:.3);v?g.fillRect(x,y+k+1,7,1):g.fillRect(x+k+1,y,1,7)}}});
  L('aluminio'+c,400,200,(g,w,h)=>{for(let i=0;i<2600;i++){const x=az()*w,y=az()*h,l=30+az()*160;g.fillStyle=az()>.5?(c?`rgba(255,255,255,${az()*.3})`:lz(az()*.16)):so(az()*(c?.05:.2));g.fillRect(x,y,l,1);g.fillRect(x-w,y,l,1)}})}
 L('cepillo',300,60,(g,w,h)=>{for(let i=0;i<500;i++){const x=az()*w,y=az()*h,l=20+az()*120;g.fillStyle=az()>.5?'rgba(255,250,235,.13)':'rgba(90,50,15,.09)';g.fillRect(x,y,l,1);g.fillRect(x-w,y,l,1)}});
 L('nogal',480,480,(g,w,h)=>{g.fillStyle='#3a261c';g.fillRect(0,0,w,h);for(let i=0;i<260;i++){const x=az()*w,a=3+az()*9,f=az()*6;g.strokeStyle=az()>.6?'rgba(211,154,98,.13)':so(.22);g.lineWidth=.6+az()*2.4;g.beginPath();for(let y=0;y<=h;y+=12)g.lineTo(x+Math.sin(y/h*6.283+f)*a,y);g.stroke()}});
 L('papel',160,160,(g,w,h)=>grano(g,w,h,3200,.09))})();

/* ---------- estado ---------- */
const S={n:'vita',exp:'inm',luz:'noche',vista:'hoy',grupo:'prio',ver:'lista',sel:0,busca:'',dice:'',...(memo.get('modo')||{})};
S.vista='hoy';
const VOTO=memo.get('voto')||{};
const E={};
for(const k of ORDEN)E[k]={g:NEG[k].gente.map((g,i)=>({i,nom:g[0],pila:g[0].split(' ')[0],mot:g[1],esp:g[2],ult:g[3],hora:g[4],que:g[5],prox:g[6],por:g[7],borr:i==5?'':g[8],lista:g[8],vencio:!!g[9],espera:!!g[2],cap:i%2==0&&i<5,falla:i==5,ia:!/persona/.test(g[1]),adj:null,est:null,sigue:null,env:null,rec:null,der:null,pide:null,jd:''})),dec:NEG[k].dec.map(()=>null)};
const N=()=>NEG[S.n],ST=()=>E[S.n],cur=()=>ST().g[S.sel];
const espera=(k=S.n)=>E[k].g.filter(g=>g.espera&&!g.der).sort((a,b)=>a.vencio-b.vencio);
const GR={cap:['Captados',g=>g.cap&&!g.der],prio:['Prioritarios',g=>g.espera&&!g.der],seg:['Seguimiento',g=>g.i>3],todas:['Todas',()=>true],inc:['Incidencias',g=>g.falla]};
const cuenta=k=>ST().g.filter(GR[k][1]).length;
const llano=t=>t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''),fin=t=>t.replace(/\.$/,'')+'.';

/* ---------- gráfico: cada oficio cuenta a su manera ---------- */
let uid=0;
function grafico(){const k=S.n,d=N(),M=9,B=102,H=74,y=v=>B-v/M*H;let s='',u=++uid;
 d.sem.forEach((v,j)=>{const X=20+j*40,Y=y(v);let top=Y;
  if(k=='vita'){for(let l=0;l<8;l++)s+=`<path d="M${X-10.5+l*3} ${B}V${v?Y:B-3}" stroke="var(--aro)" stroke-width="${l%2?.8:1.5}"/>`;s+=`<path d="M${X-12} ${v?Y:B-3}h24" stroke="var(--aro)" stroke-width="1.5"/>`}
  else if(k=='mkt'){for(let a=0;a<4;a++)for(let b=0;b<Math.max(1,Math.round(v*1.3));b++)s+=`<circle cx="${X-10.5+a*7}" cy="${B-4-b*7}" r="${(2.9-b*.09).toFixed(2)}" fill="var(--aro)"/>`;top=B-Math.max(1,Math.round(v*1.3))*7}
  else if(k=='comp'){const A=y(d.ant[j]);s+=`<rect x="${X-12}" y="${Math.min(Y,B-2)}" width="11" height="${Math.max(2,B-Y)}" fill="var(--aro)"/><rect x="${X+2}" y="${Math.min(A,B-2)}" width="10.5" height="${Math.max(2,B-A)}" fill="url(#ry${u})" stroke="var(--control)"/>`;top=Math.min(Y,A)}
  else{for(let t=0;t<=M;t++)s+=`<path d="M${X-8} ${y(t)}h${t%3?6:11}" stroke="var(--control)" opacity="${t<=v?1:.55}"/>`;s+=`<path d="M${X-8} ${B}V${Y}" stroke="var(--aro)" stroke-width="3"/><path d="M${X-4} ${Y}l12-6v12z" fill="var(--aro)"/>`;top=B-H}
  s+=`<text class="v" x="${X}" y="${top-7}">${v}</text><text x="${X}" y="124">${DIAS[j]}</text>`});
 return `<svg class="g" viewBox="0 0 280 130" role="img" aria-label="Captados por día: ${d.sem.map((v,j)=>['lunes','martes','miércoles','jueves','viernes','sábado','domingo'][j]+' '+v).join(', ')}"><defs><pattern id="ry${u}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0V4" stroke="var(--control)" stroke-width="2"/></pattern></defs><path d="M2 ${B+.5}H278" stroke="var(--borde)"/>${s}</svg>`}

/* ---------- piezas ---------- */
const menu=()=>{const it=(ic,t,a,on,n)=>`<button class="ir${a.startsWith('fuera')&&!['Contactos','Más'].includes(t)?' solo-pc':''}" data-a="${a}" data-v="${t}" id="ir-${ic}"${on?' aria-current="page"':''} title="${t}">${I[ic]}<span>${t}</span>${n?`<span class="n" aria-label="${n} esperan">${n}</span>`:''}</button>`;const w=espera().length;
 return `<div class="menu pieza honda oficio"><div class="cual"><span class="sello"><img src="${LOGOS[N().id]}" alt=""></span><span><b>${N().corto}</b><span class="c14 t2">${N().rubro}</span></span></div>
 <nav aria-label="${N().nom}">${it('inicio','Inicio','hoy',S.vista=='hoy')}${it('conv','Conversaciones','conv',S.vista=='conv',w).replace('<span>Conv','<span class="largo">Conv')}${it('contactos','Contactos','fuera')}${it('camp','Campañas','fuera')}${it('agenda','Agenda','fuera')}${it('result','Resultados','fuera')}${it('oficina','Oficina','fuera')}<button class="ir solo-cel" data-a="fuera" data-v="Más">${I.mas}<span>Más</span></button></nav>
 <div class="fin">${it('salud','Salud','fuera').replace(' solo-pc','')}${it('volver','Volver a la sala','sala')}</div></div>`};

function hoy(){const d=N(),w=espera(),p=w[0],v=w.filter(g=>g.vencio),tot=d.sem.reduce((a,b)=>a+b),ant=d.ant.reduce((a,b)=>a+b),dif=tot-ant,rest=d.dec.filter((x,i)=>ST().dec[i]==null).length;
 const tit=w.length?(w.length==1?`${p.pila} espera tu respuesta`:`${w.length} personas esperan tu respuesta`):'Nadie espera. Estás al día';
 const sub=!w.length?'Lo próximo es lo que quedó para decidir.':p.vencio?`Pasó las 24 horas: va con una plantilla.`:`Primero ${p.nom}, que espera hace ${p.esp}.${v.length?` ${v[0].nom} pasó las 24 horas y va con plantilla.`:''}`;
 return `<div class="hoy"><div class="franja sombra" id="franja" aria-hidden="true"></div>
 <header class="titular"><h1 tabindex="-1">${tit}</h1><p>${sub}</p><div class="acc">${w.length?`<button class="bt fuerte" id="resp" data-a="abre" data-v="${p.i}">Responder a ${p.pila}</button>${w.length>1&&S.exp!='prod'?`<button class="bt liso" data-a="conv">${w.length==2?'Ver a los 2':'Ver a los '+w.length}</button>`:''}`:`<button class="bt fuerte" data-a="grupo" data-v="seg">Ver el seguimiento</button>`}</div></header>
 <div class="lado"><div class="col">
 ${S.exp=='prod'?`<section class="caja pieza clara oficio"><h2>Esperan tu respuesta</h2>${w.length?w.map(g=>`<div class="turno"><span><b>${g.nom}</b><span class="c14 t2">${g.mot}<span class="solo-cel">&nbsp;· ${g.esp}</span></span></span><span class="c14">${g.prox}</span><span class="c14 t2">${g.esp}</span><button class="bt" id="t-${g.i}" data-a="abre" data-v="${g.i}" aria-label="Responder a ${g.nom}">Responder</button></div>`).join(''):'<p style="padding:10px 0">Nadie espera. Estás al día.</p>'}</section>`:''}
 <section class="caja pieza clara oficio"><h2>Para decidir${rest?` · ${rest}`:''}</h2>${d.dec.map((x,i)=>{const r=ST().dec[i];return r==null?`<div class="nota"><span class="lamp" aria-hidden="true"></span><span><b>${x[0]}</b><span class="c14 t2 det">${x[1]}</span></span><span class="par">${[['no',x[3],''],['si',x[2],' fuerte']].map(([a,t,c])=>`<button class="bt dec${c}" id="${a}-${i}" data-a="${a}" data-v="${i}" aria-label="${t}: ${x[0]}">${I[a]}<span class="pal">${t}</span><span class="glosa" aria-hidden="true"><b>${t}</b> ${x[0]}</span></button>`).join('')}</span></div>`:`<div class="nota hecha"><span class="lamp off" aria-hidden="true"></span><span><b>${x[0]}</b><span class="c14 t2">${r?x[4]:x[5]}</span></span><button class="bt liso" id="des-${i}" data-a="desdec" data-v="${i}" aria-label="Deshacer: ${x[0]}">Deshacer</button></div>`}).join('')}</section></div><div class="col">
 <section class="caja pieza clara oficio"><h2>Agenda</h2>${d.cit.map(c=>`<div class="cita"><span class="c14 t2">${c[0]}</span><span><b>${c[1]}</b><span class="c14 t2"> · ${c[2]}</span></span></div>`).join('')}</section>
 <section class="caja pieza clara oficio"><h2>Captados esta semana</h2><div class="total"><b>${tot}</b><span class="c14 t2">${dif>0?dif+' más que la anterior':dif<0?-dif+' menos que la anterior':'igual que la anterior'} · ${cuenta('cap')} sin derivar</span></div>${grafico()}${S.n=='comp'?'<p class="c14 t2">Lleno, esta semana. Rayado, la anterior.</p>':''}</section>
 </div></div>
 <div class="jv">${S.dice?`<div class="dice madera sombra nuevo" role="status"><p>${S.dice}</p></div>`:''}<form data-f="jv">${JV}<input id="jv" name="t" aria-label="Pedile algo a Jarvis" placeholder="Pedile algo a Jarvis" autocomplete="off"><button class="bt">Pedir</button></form></div></div>`}

function filas(){const b=llano(S.busca.trim()),l=ST().g.filter(b?g=>llano(g.nom+' '+g.mot).includes(b):GR[S.grupo][1]).sort((x,y)=>S.grupo=='prio'?x.vencio-y.vencio:0);
 return l.length?l.map(g=>`<li><button class="fila" id="fila-${g.i}" data-a="abre" data-v="${g.i}"${g.i==S.sel?' aria-current="true"':''}><b>${g.nom}</b><span class="hora t2">${g.est?'Recién':S.exp=='prod'&&g.espera&&!g.der?'hace '+g.esp:g.hora}</span><span class="d">${g.mot}</span><span class="d m u t2">${g.est||g.der?'':`${g.espera?'<span class="lamp" aria-hidden="true"></span>':''}`}${g.der?`Derivado a ${g.der}`:S.n=='comp'?(g.falla?I.no+'No entregado':g.est?I.sale+'Le escribiste':I.entra+(g.espera?`Te escribió hace ${g.esp}`:'Te escribió')):g.est?I.sale+esc(g.env||g.envAdj):g.espera?`Espera hace ${g.esp}`:g.falla?I.no+'No entregado':esc(g.ult)}${g.espera&&!g.der&&!g.ia?' · Atendés vos':''}</span></button></li>`).join(''):`<li class="vacia">${b?`<p>Nadie coincide con «${esc(S.busca)}».</p><button class="bt" data-a="limpia">Borrar la búsqueda</button>`:S.grupo=='inc'?'<p>Nada trabado. Si un envío falla, aparece acá.</p>':S.grupo=='prio'?'<p>Nadie espera respuesta.</p><button class="bt" data-a="grupo" data-v="seg">Ver el seguimiento</button>':'<p>No queda nadie en este grupo.</p>'}</li>`}

const llave=(g,id,c)=>`<button class="llave ${c}" id="${id}" data-a="ia" role="switch" aria-checked="${g.ia}"><span class="pista" aria-hidden="true"></span>Atiende el asistente</button>`;
const linea=()=>`Entró por WhatsApp oficial (Meta) · ${N().corto} principal`;
function pie(g){const w=espera();
 if(g.est){const s=w[0];return `<div class="pie"><div class="ok nuevo"><p>${I.si}<span>Respondido. ${w.length?`${w.length==1?'Queda':'Quedan'} ${w.length} por contestar.`:'Nadie más espera.'}</span></p><div class="fl">${s?`<button class="bt fuerte" id="sigue" data-a="abre" data-v="${s.i}">Seguir con ${s.pila}</button>`:''}<button class="bt${s?'':' fuerte'}" id="ainicio" data-a="hoy">Volver al Inicio</button></div></div></div>`}
 if(g.vencio)return `<div class="pie">${llave(g,'ia-cel','solo-cel')}<div class="plan"><p class="c14">Pasaron más de 24 horas. WhatsApp solo deja mandar una plantilla aprobada:</p><p class="hojita">Hola, ${g.pila}. Te escribo de ${N().nom} por tu consulta. ¿Querés que sigamos?</p><div class="fl"><button class="bt fuerte" id="pl1" data-a="plantilla" data-v="yo">Enviar y seguir yo</button><button class="bt" id="pl2" data-a="plantilla" data-v="bot">Enviar y que siga el asistente</button></div></div></div>`;
 return `<div class="pie">${llave(g,'ia-cel','solo-cel')}<form class="ed" data-f="enviar"><label>${g.borr==g.lista&&g.lista?'La preparó Jarvis. Editala o mandala':'Tu respuesta'}<textarea id="borr" name="t">${esc(g.borr)}</textarea></label><div class="mandar"><label class="bt clip" title="Adjuntar foto, video o PDF">${I.clip}<span class="sr">Adjuntar foto, video o PDF</span><input class="sr" type="file" id="adj" accept="image/jpeg,image/png,video/mp4,video/3gpp,application/pdf"></label><button class="bt fuerte">Enviar</button></div>${g.adj?`<p class="adj c14">Adjunto: ${esc(g.adj)} <button type="button" class="bt liso" id="quita" data-a="quita">Quitar</button></p>`:''}<p class="ayuda c14 t2">${g.ia?'Al enviar un mensaje, tomás el chat y el asistente se pausa.':'Atendés vos: el asistente no escribe.'}</p></form></div>`}

// Un solo texto para la tarjeta del celular y la columna de la PC.
const paso=g=>g.est?'Esperar la respuesta de '+g.pila:g.falla?'Escribirle por otro medio':g.prox;
function charla(){const g=cur(),d=N(),pri=g.i==0?d.chat:null;
 return `<section class="charla pieza clara oficio" aria-label="Conversación con ${g.nom}"><header class="ch-cab"><button class="bt solo-cel" data-a="lista" aria-label="Volver a la lista">${I.volver}</button><div><h2 tabindex="-1">${g.nom}</h2><span class="c14 t2">${g.mot}</span><span class="c14 t2 solo-pc renglon">${linea()}</span></div>${llave(g,'ia-pc','solo-pc')}</header>
 <button class="asoma solo-cel" id="asoma" data-a="jarvis">${JV}<span>${paso(g)}</span>${I.volver.replace('class="i"','class="i" style="transform:scaleX(-1)"')}</button>
 <div class="msjs" id="msjs" tabindex="0" role="log" aria-label="Mensajes"><span class="dia">${g.hora=='Ayer'?'Ayer':'Hoy'}<span class="solo-cel">&nbsp;</span></span><span class="dia solo-cel">${linea()}</span>${pri?`<div class="glo el">${pri[0]}<span class="hora">10:58</span></div><div class="glo yo">${pri[1]}<span class="hora">Asistente · 10:59 · Leído</span></div>`:`<div class="glo yo">¡Hola, ${g.pila}! Soy el asistente de ${d.nom}. ¿En qué te ayudo?<span class="hora">Asistente · Leído</span></div>`}<div class="glo el">${esc(g.ult)}<span class="hora">${g.hora}</span></div>${g.falla?`<div class="glo yo">${esc(g.lista)}<span class="hora">Vos · Ayer · No entregado</span></div><div class="falla c14"><b>Meta no pudo entregarle el mensaje a ese número.</b><br>Qué hacer: escribile por otro medio o esperá a que te escriba.</div>`:''}${g.est?`<div class="glo yo nuevo">${g.envAdj?`<span class="arch">${I.clip}${esc(g.envAdj)}</span>`:''}${esc(g.env)}<span class="hora">Vos · recién · <span id="est">${g.est}</span>${g.sigue?`<br>${g.sigue}`:''}</span></div>`:''}</div>${pie(g)}</section>`}

function jarvis(){const g=cur(),d=N(),der=g.der?`<p>Derivado a ${fin(g.der)}${g.espera&&!g.est?' Sale de tu lista de espera.':''}</p><button class="bt" id="dder" data-a="dder">Deshacer</button>`:g.pide?`<p>¿Le pasás ${g.nom} a ${g.pide}? Se abre WhatsApp con el resumen listo y lo mandás vos.</p><div class="fl"><button class="bt fuerte" id="der2" data-a="der2">Derivar a ${g.pide.split(' ').slice(0,2).join(' ')}</button><button class="bt" data-a="dcan">Cancelar</button></div>`:`<div class="fl">${d.pros.map((p,i)=>`<button class="bt" id="der-${i}" data-a="der" data-v="${p}">${p}</button>`).join('')}</div>`;
 return `<aside class="jarvis" aria-label="Jarvis"><header class="j-cab"><button class="bt solo-cel" data-a="chat" aria-label="Volver a la conversación">${I.volver}</button>${JV}<h2 tabindex="-1">Jarvis</h2></header><div class="j-cu">
 <section><h3>Próximo paso</h3><p class="prox">${paso(g)}</p><p class="c14 t2">${g.est?'Ya le contestaste. Si no responde mañana, te aviso.':g.falla?'Tu último mensaje no se entregó.':g.por}</p></section>
 <section><h3>Qué pasó</h3><p>${g.que}</p></section>
 <section><h3>Recordarme</h3><div class="tres">${CUANDO.map((c,i)=>`<button class="bt" id="rec-${i}" data-a="rec" data-v="${c}" aria-pressed="${g.rec==c}">${c}</button>`).join('')}</div></section>
 <section><h3>Derivar ${d.a}</h3><div class="pro">${der}</div></section>
 ${g.jd?`<section class="nuevo" role="status"><p>${g.jd}</p></section>`:''}</div>
 <div class="pedir"><form data-f="pedir">${JV}<input id="pide" name="t" aria-label="Pedile algo a Jarvis sobre ${g.pila}" placeholder="${g.vencio||g.est||!g.borr?'Recordame mañana':'Hacela más corta'}" autocomplete="off"><button class="bt">Pedir</button></form></div></aside>`}

const conv=()=>`<div class="conv" data-ver="${S.ver}"><section class="lista pieza clara oficio" aria-label="Conversaciones"><h1 class="sr" tabindex="-1">Conversaciones</h1><label class="busca">${I.buscar}<span class="sr">Buscar por nombre o motivo</span><input id="busca" type="search" placeholder="Buscar" value="${esc(S.busca)}" autocomplete="off"></label>
 <div class="grupos" role="group" aria-label="Grupos">${Object.keys(GR).map(k=>`<button class="gru" id="gr-${k}" data-a="grupo" data-v="${k}"${k==S.grupo&&!S.busca?' aria-current="true"':''}><b>${cuenta(k)}</b>${GR[k][0]}</button>`).join('')}</div><ul class="filas" id="filas">${filas()}</ul></section>${charla()}${jarvis()}</div>`;

const arriba=()=>S.vista=='conv'&&S.ver!='lista'?'':`<header class="arriba pieza honda oficio solo-cel"><button class="bt" data-a="sala" aria-label="Volver a la sala">${I.volver}</button><span class="sello"><img src="${LOGOS[N().id]}" alt=""></span><b>${N().corto}</b></header>`;

/* ---------- pintar ---------- */
const idx=()=>ORDEN.indexOf(S.n);
const url=(i,f)=>`url(foto/${i}-${S.luz}-${f}.webp)`;
function pintar(entra,foco){
 const a=document.activeElement,id=a&&a.id,sel=a&&a.selectionStart,sc=['#filas','.lado','.hoy','.j-cu'].map(s=>[s,q(s)?.scrollTop]);
 Object.assign(P.dataset,{n:S.n,exp:S.exp,luz:S.luz,vista:S.vista});
 q('#marco').innerHTML=arriba()+menu()+`<main class="cuerpo">${S.vista=='hoy'?hoy():conv()}</main>`;
 if(entra)q('.cuerpo>div').classList.add('entra');else for(const [s,t] of sc)if(t&&q(s))q(s).scrollTop=t;
 q('#foto').style.backgroundImage=url(idx(),angosto.matches?'alta':'ancha');if(q('#franja'))q('#franja').style.backgroundImage=url(idx(),angosto.matches?'alta':'ancha');
 const b=q('#borr');if(b)alto(b);const m=q('#msjs');if(m)m.scrollTop=m.scrollHeight;
 const el=foco?q(foco):id&&document.getElementById(id);if(el){el.focus({preventScroll:!foco||/^h|\.ch|h2|h1/.test(foco)});if(!foco&&sel!=null&&el.setSelectionRange)try{el.setSelectionRange(sel,sel)}catch(e){}}
 barra();escena()}
const alto=b=>{b.style.height='0';b.style.height=Math.min(250,Math.max(74,b.scrollHeight+2))+'px'};
let ta;function aviso(t){const a=q('#aviso');a.textContent=t;a.hidden=false;clearTimeout(ta);ta=setTimeout(()=>a.hidden=true,3800)}

/* ---------- Jarvis: contesta con los datos de este negocio, nada más ---------- */
function contesta(t){t=t.toLowerCase();const w=espera(),d=N();
 if(/esper|respond|contest|prior/.test(t))return w.length?`${w.length==1?'Espera':'Esperan'} ${w.map(g=>`${g.nom} (${g.esp})`).join(', ')}. Ya dejé lista la respuesta para ${w[0].pila}.`:'Nadie espera. Estás al día.';
 if(/agenda|hoy|llamad|cita|visita/.test(t))return 'En la agenda: '+d.cit.map(c=>`${c[0]}, ${c[1]}`).join('; ')+'.';
 if(/captad|semana|resultad|cu[aá]nt/.test(t)){const s=d.sem.reduce((a,b)=>a+b),m=Math.max(...d.sem);return `Esta semana hubo ${s} captados. El mejor día fue el ${['lunes','martes','miércoles','jueves','viernes','sábado','domingo'][d.sem.indexOf(m)]}, con ${m}.`}
 return 'En esta muestra contesto tres cosas: quién espera, la agenda y los captados de la semana.'}
function pideDe(g,t){const s=llano(t);
 if(/cort|breve/.test(s)&&!g.vencio&&!g.est&&g.borr){g.ant=g.borr;const o=g.borr.split(/(?<=[.!?])\s+/);const c=o.length>2?[o[0],...o.slice(1).filter(x=>/\?/.test(x)).slice(-1)].join(' '):g.borr;g.borr=g.lista=c;return c.length<g.ant.length?'Listo: la acorté. Está en el campo de respuesta.':'Ya es lo más corta posible sin perder la pregunta.'}
 if(/recor|avis/.test(s)){const c=/lunes/.test(s)?2:/manana/.test(s)?1:/hoy/.test(s)?0:-1;if(c<0)return '¿Para cuándo? Decime hoy, mañana o lunes.';g.rec=CUANDO[c];return `Te lo recuerdo: ${CUANDO[c]}. En la muestra los horarios son esos tres.`}
 if(/deriv|pasa/.test(s)&&!g.der){const p=N().pros.filter(x=>llano(x).split(/[ .]+/).some(y=>y.length>2&&!/^dra?$/.test(y)&&s.includes(y)));if(!p.length)return `¿A quién? Está ${N().pros.map(x=>x.replace(/ \S\.$/,'')).join(' o ')}.`;g.pide=p[0];return `Dejé preparada la derivación a ${fin(g.pide)} Falta tu confirmación.`}
 return 'En esta muestra puedo acortar la respuesta, dejarte un recordatorio o preparar la derivación.'}
function enviado(g,t,ia=false){g.falla=false;g.ia=ia;g.envAdj=g.adj;g.adj=null;g.est='Enviado';
 // Los mismos tres estados del chat real, uno detrás del otro.
 ['Entregado','Leído'].forEach((e,i)=>setTimeout(()=>{g.est=e;const x=q('#est');if(x&&S.vista=='conv'&&cur()===g)x.textContent=e},1100*(i+1)));
 g.env=t||'';g.espera=false;S.dice='';cifras()}
function cifras(){const n=DATOS.negocios[idx()];n.esperan=espera().length;n.captados=cuenta('cap')}

const A={
 hoy(){S.vista='hoy';S.busca='';pintar(1,'h1')},conv(){S.vista='conv';S.ver='lista';S.grupo=espera().length?'prio':'todas';const w=espera()[0];if(w)S.sel=w.i;pintar(1,angosto.matches?'.lista h1':'.ch-cab h2')},
 abre(v){const e=S.vista!='conv';S.vista='conv';S.sel=+v;S.ver='chat';if(e)S.grupo=GR.prio[1](cur())?'prio':'todas';pintar(e,angosto.matches||!cur().espera||cur().vencio?'.ch-cab h2':'#borr')},
 grupo(v){const e=S.vista!='conv';S.vista='conv';S.ver='lista';S.grupo=v;S.busca='';const l=ST().g.filter(GR[v][1]);if(l.length&&!l.includes(cur()))S.sel=l[0].i;pintar(e,e?'.lista h1':'#gr-'+v)},
 lista(){S.ver='lista';pintar(0,'#fila-'+S.sel)},chat(){S.ver='chat';pintar(0,'#asoma')},jarvis(){S.ver='jarvis';pintar(0,'.j-cab h2')},limpia(){S.busca='';pintar(0,'#busca')},
 si(v){ST().dec[v]=true;pintar(0,'#des-'+v)},no(v){ST().dec[v]=false;pintar(0,'#des-'+v)},desdec(v){ST().dec[v]=null;pintar(0,'#si-'+v)},
 plantilla(v){const g=cur();enviado(g,`Hola, ${g.pila}. Te escribo de ${N().nom} por tu consulta. ¿Querés que sigamos?`,v=='bot');g.sigue=v=='bot'?'Elegiste: sigue el asistente':'Elegiste: seguís vos';pintar(0,espera().length?'#sigue':'#ainicio');aviso(v=='bot'?'Enviada. Sigue el asistente.':'Enviada. Seguís vos.')},
 ia(){const g=cur();g.ia=!g.ia;pintar();aviso(g.ia?'Atiende el asistente':'Atendés vos: el asistente no escribe')},quita(){cur().adj=null;pintar(0,'#adj')},
 rec(v){const g=cur();g.rec=g.rec==v?null:v;pintar();aviso(g.rec?'Te lo recuerdo: '+v:'Recordatorio quitado')},
 der(v){cur().pide=v;pintar(0,'#der2')},dcan(){cur().pide=null;pintar(0,'#der-0')},der2(){const g=cur();g.der=g.pide;g.pide=null;cifras();pintar(0,'#dder')},dder(){cur().der=null;cifras();pintar(0,'#der-0')},
 fuera(v){aviso(`${v} no está en esta muestra. Se abren Inicio y Conversaciones.`)},sala(){aviso('La sala es la muestra del Inicio que ya aprobaste.')},
 neg(v){if(v!=S.n){S.n=v;S.sel=0;S.busca='';S.dice='';S.ver='lista';S.grupo='prio';const w=espera()[0];if(w)S.sel=w.i;guarda();pintar(1,'#n-'+v);if(!q('#hoja').hidden)hoja()}},
 exp(v){S.exp=v;guarda();pintar(1);if(!q('#hoja').hidden)hoja()},luz(v){S.luz=v;guarda();pintar();if(!q('#hoja').hidden)hoja()},
 voto(){VOTO[S.n]='sí';memo.set('voto',VOTO);barra();if(!q('#hoja').hidden)hoja();const f=ORDEN.filter(k=>!VOTO[k]);aviso(f.length?`${N().corto}: este sí. Falta ver ${f.map(k=>NEG[k].corto).join(', ')}.`:'Las cuatro respondidas. Copiá tus respuestas desde «Ajustar esto…».')},
 hoja(){if(q('#hoja').hidden)hoja(1);else cierra()},cierra(){cierra()},
 async copia(){const t='Muestra adentro de cada negocio:\n'+ORDEN.map(k=>'- '+NEG[k].corto+': '+(VOTO[k]||'sin respuesta')).join('\n');try{await navigator.clipboard.writeText(t);aviso('Respuestas copiadas')}catch(e){const x=q('#copia');x.hidden=false;x.value=t;x.focus();x.select();aviso('Copialas del recuadro')}}
};
const guarda=()=>memo.set('modo',{n:S.n,exp:S.exp,luz:S.luz});
const seg=(t,a,o)=>`<div class="seg" role="group" aria-label="${t}">${o.map(([v,x])=>`<button data-a="${a}" data-v="${v}" id="${a}-${v}" aria-pressed="${S[a]==v}">${x}</button>`).join('')}</div>`;
const segs=()=>seg('Forma de trabajar','exp',[['prod','Productivo'],['inm','Inmersivo']])+seg('Luz','luz',[['noche','Noche'],['dia','Día']]);
function barra(){const a=document.activeElement?.id;q('#barra').innerHTML=`<span class="di">Muestra · datos inventados</span><span class="esp"></span><div class="seg" id="quien" role="group" aria-label="Negocio">${ORDEN.map(k=>`<button id="n-${k}" data-a="neg" data-v="${k}" aria-pressed="${k==S.n}" aria-label="${NEG[k].nom}${VOTO[k]?', respondido':''}"><img data-k="${k}" src="${LOGOS[NEG[k].id]}" alt=""><span class="nom">${NEG[k].corto}</span>${VOTO[k]?I.si.replace('class="i"','class="i ya"'):''}</button>`).join('')}</div>${segs()}<span class="esp"></span><button class="bt pc" id="ajusta" data-a="hoja">Ajustar esto…</button><button class="bt fuerte pc" id="voto" data-a="voto">Este sí</button><button class="bt" id="mas" data-a="hoja" aria-label="Opciones de la muestra">${I.ajuste}</button>`;if(a&&q('#barra').querySelector('#'+a))document.getElementById(a).focus()}
function hoja(foco){const h=q('#hoja'),v=VOTO[S.n]||'',x=v.startsWith('ajustar: ')?v.slice(9):q('#nota')?.dataset.n==S.n?q('#nota').value:'';h.hidden=false;
 h.innerHTML=`<h2 tabindex="-1">${N().corto}: ¿qué cambiarías?</h2>${angosto.matches?`<div class="op">${segs().replace(/id="/g,'id="h-')}</div>`:''}<label class="sr" for="nota">Qué ajustar</label><textarea id="nota" data-n="${S.n}" placeholder="Por ejemplo: las letras más grandes">${esc(x)}</textarea><div class="fl"><button class="bt fuerte" data-a="guardanota">Guardar el ajuste</button>${angosto.matches?'<button class="bt" data-a="voto">Este sí</button>':''}<button class="bt liso" data-a="cierra">Cerrar</button></div>
 <ul style="margin-top:14px">${ORDEN.map(k=>`<li><span>${NEG[k].corto}</span><span class="c14">${VOTO[k]?esc(VOTO[k]=='sí'?'Este sí':VOTO[k]):'Sin respuesta'}</span></li>`).join('')}</ul><button class="bt" data-a="copia" style="margin-top:10px">Copiar respuestas</button><textarea id="copia" aria-label="Respuestas para copiar" hidden readonly></textarea>`;
 if(foco)q('h2',h).focus()}
A.guardanota=()=>{const t=q('#nota').value.trim();if(!t){aviso('Escribí qué cambiarías');q('#nota').focus();return}VOTO[S.n]='ajustar: '+t;memo.set('voto',VOTO);barra();hoja();aviso('Ajuste guardado')};
function cierra(){q('#hoja').hidden=true;const b=angosto.matches?q('#mas'):q('#ajusta');b&&b.focus()}

document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b)A[b.dataset.a](b.dataset.v)});
document.addEventListener('submit',e=>{e.preventDefault();const f=e.target.dataset.f,t=new FormData(e.target).get('t').trim(),g=cur();
 if(f=='jv'){if(!t){S.dice='Preguntame quién espera, qué hay en la agenda o cómo viene la semana.'}else S.dice=esc(contesta(t));pintar(0,'#jv')}
 if(f=='pedir'){g.jd=t?pideDe(g,t):'Puedo acortar la respuesta, dejarte un recordatorio o preparar la derivación.';pintar(0,'#pide');const j=q('.j-cu');j.scrollTop=j.scrollHeight}
 if(f=='enviar'){if(!t&&!g.adj){aviso('Escribí la respuesta o adjuntá un archivo');q('#borr').focus();return}enviado(g,t);pintar(0,espera().length?'#sigue':'#ainicio')}});
document.addEventListener('input',e=>{if(e.target.id=='borr'){cur().borr=e.target.value;alto(e.target)}if(e.target.id=='busca'){S.busca=e.target.value;q('#filas').innerHTML=filas();document.querySelectorAll('.gru').forEach(b=>b.toggleAttribute('aria-current',!S.busca&&b.dataset.v==S.grupo))}});
document.addEventListener('keydown',e=>{if(e.key!='Escape')return;if(!q('#hoja').hidden)cierra();else if(S.dice&&S.vista=='hoy'){S.dice='';pintar(0,'#jv')}else if(S.vista=='conv'){if(S.busca)A.limpia();else if(angosto.matches&&S.ver!='lista')S.ver=='jarvis'?A.chat():A.lista();else A.hoy()}});
document.addEventListener('change',e=>{if(e.target.id=='adj'&&e.target.files[0]){cur().adj=e.target.files[0].name;pintar(0,'#quita');aviso('Adjuntado. En la muestra no se sube a ningún lado')}});
angosto.addEventListener('change',()=>pintar());

/* ---------- la sala en vivo: solo donde ayuda y el equipo puede ---------- */
let sala=0,ult='';
const puede=()=>{if(angosto.matches||reducido.matches||S.exp!='inm'||navigator.connection?.saveData||(navigator.hardwareConcurrency||4)<4)return false;try{const g=document.createElement('canvas').getContext('webgl2');if(!g)return false;const d=g.getExtension('WEBGL_debug_renderer_info');return window.FORZAR3D||!/swiftshader|llvmpipe|software/i.test(d?g.getParameter(d.UNMASKED_RENDERER_WEBGL):'')}catch(e){return false}};
const trae=s=>new Promise((ok,no)=>{const e=document.createElement('script');e.src=s;e.onload=ok;e.onerror=no;document.body.append(e)});
async function armar(){sala=1;try{const R=window.RUTA_SALA||(s=>`sala/${s}.js`);for(const s of [R('pantallas'),'escenario.js'])await trae(s);
  window.LOGOS_IMG=await Promise.all(DATOS.negocios.map(async n=>{const i=new Image();i.src=n.logo;await i.decode();return i}));
  for(const s of ['three','escena','exterior','interior','sala','arranque'])await trae(R(s));
  q('#stage').addEventListener('webglcontextlost',baja);SALA.siSeTraba(baja);SALA.quieto(true);SALA.luz(1,true);sala=2;ult='';escena();
  setTimeout(()=>{if(sala==2){SALA.quieto(false);escena()}},900)}catch(e){baja()}}
function baja(){sala=3;P.classList.remove('con3d');try{SALA.pausar(true)}catch(e){}}
let tp;function escena(){if(!sala&&puede()){(window.requestIdleCallback||setTimeout)(()=>{if(!sala)armar()});return}
 if(sala!=2)return;const va=S.exp=='inm'&&!angosto.matches&&!reducido.matches;P.classList.toggle('con3d',va);clearTimeout(tp);if(!va){SALA.pausar(true);ult='';return}
 const i=idx(),n=DATOS.negocios[i],k=[i,S.vista,S.luz].join(),datos=n.esperan+'-'+n.captados;
 if(ult!=k+datos){SALA.pausar(false);SALA.ponerHora(S.luz=='dia'?11:21.5);Escenario.de(i);
  // Entrar a la bandeja acerca la cámara al monitor; volver la aleja.
  SALA.ir(()=>{const v=SALA.vista.puesto(i).slice();if(S.vista=='conv')for(let a=0;a<3;a++)v[a]+=(v[a+3]-v[a])*.35;return v},300*(ult&&ult.split(',')[0]!=i?5:3));SALA.repintar();ult=k+datos}
 if(S.vista=='conv')tp=setTimeout(()=>SALA.pausar(true),1200)}
reducido.addEventListener('change',()=>escena());
pintar();
})();
