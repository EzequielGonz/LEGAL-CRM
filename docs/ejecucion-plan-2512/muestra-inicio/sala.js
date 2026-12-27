// Motor de la sala: cámara, encendido de luces, foco, calidad y etiquetas ancladas a los escritorios.
// Escena, exterior, interior y lente son de Codex (Oficina V3); acá se manejan.
const post=new T.Scene(),flat=new T.OrthographicCamera(-1,1,1,-1,0,1);
const target=new T.WebGLRenderTarget(32,32,{samples:4,type:T.HalfFloatType});
target.depthTexture=new T.DepthTexture(32,32,T.UnsignedIntType);
const fx=new T.ShaderMaterial({uniforms:{zmap:{value:target.depthTexture},image:{value:target.texture},px:{value:new T.Vector2()}},
  vertexShader:'varying vec2 coord;void main(){coord=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'void main(){}'});
post.add(new T.Mesh(new T.PlaneGeometry(2,2),fx));
let elapsed=0,pose=[],isTall=false,animTime=0,nivel=2,manual=false,reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
window.armarSala=function(animExterior,animInterior){
  const PUESTOS=[[-3.27,-.812,.19],[-1.18,-.916,-.08],[1.06,.736,.033],[3.22,.73,-.116]];
  const OJO=[[1.0,1.78,1.75,46],[.95,1.74,1.8,46],[-.95,1.7,1.75,46],[-.78,1.62,1.62,46]];
  const local=([x,z,a],lx,y,lz)=>[x+lx*cos(a)+lz*sin(a),y,z-lx*sin(a)+lz*cos(a)];
  const vista={
    general:()=>isTall?[4.6,2.7,7.9,1.35,1.5,-1,74]:[4.75,2.62,6.45,-.35,1.62,-.95,46],
    afuera:()=>isTall?[5.6,2.2,6.95,1.3,1.75,-1.6,58]:[5.7,1.95,6.9,-.9,1.9,-1.4,38],
    pared:()=>isTall?[1.6,1.95,2.6,1.6,1.55,-4,66]:[1.15,2.2,1.05,1.52,2.12,-4,45],
    puesto:i=>{const o=OJO[i],e=local(PUESTOS[i],...o),t=local(PUESTOS[i],0,isTall?.98:1.12,-.12);return [...e,...t,isTall?62:o[3]]}
  };
  // La ciudad sigue la hora real: d es cuánta luz de día hay y c cuánto color de sol bajo.
  const muelle=scene.getObjectByName('Oficina · muelle nocturno'),afueraM=[];
  let agua=null;muelle.traverse(o=>{const m=o.material;if(!m)return;if(m.uniforms?.uDia)agua=m;else if(m.isMeshBasicMaterial&&!afueraM.includes(m))afueraM.push(m);if(o.isPoints)o.userData.farol=true});
  const cieloNoche=outside.material.map;let dia={d:0,c:0};
  function cieloDe(d,c){return tex(2048,1024,(g,w,h)=>{
    const mez=(a,b,u)=>new T.Color(a).lerp(new T.Color(b),u),tono=(n,di,b)=>'#'+mez(n,di,d).lerp(new T.Color(b),c*.75).getHexString();
    const l=g.createLinearGradient(0,0,0,h*.56);
    [[0,'#101b35','#2f6fae','#33406f'],[.45,'#2a4560','#6fa5cf','#8d6f93'],[.8,'#5d7388','#b7d2e2','#f0a878'],[1,'#8b8794','#e3ebec','#ffd9a0']].forEach(([y,...t])=>l.addColorStop(y,tono(...t)));
    g.fillStyle=l;g.fillRect(0,0,w,h);
    for(let i=0;i<150;i++){const x=rnd()*w,y=90+rnd()*410,a=60+rnd()*190,b=5+rnd()*20;for(const s of [-w,0,w]){g.save();g.translate(x+s,y);g.scale(a,b);const q=g.createRadialGradient(0,0,0,0,0,1);
      q.addColorStop(0,c>.3?'rgba(255,214,178,.16)':'rgba(255,255,255,.17)');q.addColorStop(1,'rgba(255,255,255,0)');g.fillStyle=q;g.fillRect(-1,-1,2,2);g.restore()}}
    for(let x=0;x<w;){const a=3+rnd()*9,y=548-rnd()**2*40;g.fillStyle=tono('#354a60','#9db4c4','#a07b80');g.fillRect(x,y,a,h-y);x+=a+rnd()*3}})}
  function ponerHora(hr){
    const sube=(a,b)=>{const u=Math.min(1,Math.max(0,(hr-a)/(b-a)));return u*u*(3-2*u)};
    const d=sube(5.6,7.6)*(1-sube(18.6,20.6)),c=Math.min(1,Math.max(0,1-Math.abs(hr-6.6)/1.3)+Math.max(0,1-Math.abs(hr-19.6)/1.4));
    dia={d,c};outside.material.map=d+c>.02?cieloDe(d,c):cieloNoche;outside.material.needsUpdate=true;
    const f=new T.Color(1,1,1).lerp(new T.Color(1.85,1.82,1.78),d).lerp(new T.Color(1.75,1.35,1.2),c*.6);afueraM.forEach(m=>{const u=m.userData;m.color.copy(f);
      if(u.dia){m.map=d>.45?u.dia:u.noche;if(d>.45)m.color.setRGB(1.02,1,.97).lerp(new T.Color(1.02,.78,.66),c*.7)}});
    agua.uniforms.uDia.value=Math.max(d,c*.75);agua.uniforms.uTono.value.set(.13+.12*c,.25,.35-.06*c);
    key.color.setHex(0x91bfff).lerp(new T.Color(0xffe3bd),d).lerp(new T.Color(0xffa766),c*.8);
    muelle.traverse(o=>{if(o.userData.farol)o.visible=d<.6});pendiente=true;
  }
  // Encendido. Se guardan los valores de día de trabajo y se escalan por etapa.
  const luces=scene.children.filter(o=>o.isPointLight).map(o=>({o,v:o.intensity}));
  const tibias=[...new Set([warm,bright,...(()=>{const s=[];scene.traverse(o=>{const m=o.material;if(m&&m.isMeshBasicMaterial&&m.map&&o.geometry===Gball)s.push(m)});return s})()])].map(m=>({m,v:m.color.clone()}));
  const halos=[];scene.traverse(o=>{if(o.isSprite)halos.push({m:o.material,v:o.material.opacity})});
  const derrames=[];scene.traverse(o=>{const m=o.material;if(m&&m.isMeshBasicMaterial&&m.transparent&&m.blending===T.AdditiveBlending)derrames.push({m,v:m.opacity})});
  const cielo=skyLight.intensity,relleno=fill.intensity,luna=key.intensity;
  let luz=0,luzHasta=0;
  const tramo=(a,b)=>{const u=Math.min(1,Math.max(0,(luz-a)/(b-a)));return u*u*(3-2*u)};
  // Arranque de lámpara: dos parpadeos cortos y queda. Con movimiento reducido no parpadea.
  const chispa=(a,b)=>{const u=(luz-a)/(b-a);if(u<=0)return 0;if(u>=1||reduced)return tramo(a,b);return tramo(a,b)*(u>.18&&u<.26?.35:u>.4&&u<.45?.6:1)};
  function aplicarLuz(){
    const lamp=chispa(.12,.5),cinta=tramo(.3,.75),pant=tramo(.5,.95);
    tibias.forEach(({m,v})=>m.color.copy(v).multiplyScalar(.035+.965*lamp));
    halos.forEach(({m,v})=>m.opacity=v*lamp);
    derrames.forEach(({m,v})=>m.opacity=v*cinta);
    luces.forEach(({o,v},i)=>o.intensity=v*(i%2?lamp:cinta));
    charts.forEach((m,i)=>m.color.setScalar(.05+.95*tramo(.48+i*.07,.66+i*.08)));
    title.color.setHex(0xffebc2).multiplyScalar(.12+.88*pant);
    skyLight.intensity=cielo*(.26+.74*cinta)*(1+.45*dia.d);fill.intensity=relleno*(.12+.88*cinta);key.intensity=luna*(.62+.38*cinta)*(1+.95*dia.d+.5*dia.c);
  }
  // Pulso de Jarvis: los aros del techo respiran mientras piensa.
  let pulso=0,pulsoHasta=0;
  const presupuesto=[560000,1050000,1840000,3400000];
  let ancho=1,alto=1,corrimiento=0,corrHasta=0,bajada=0,bajHasta=0,puntero=[0,0],par=[0,0];
  let move=null,activo=true,last=performance.now(),ultima=0,medir=0,marcas=0,rapidas=0,pendiente=false,lentos=0,malas=0,primeros=0,desdeT=0,dibujos=0,alTrabarse=null;
  nivel=innerWidth<700?1:2;
  if(matchMedia('(pointer: coarse)').matches)nivel=1;
  const nodo=$('mundo'),anclas=[];
  function resize(){
    const w=nodo.clientWidth,h=nodo.clientHeight;if(!w||!h)return;
    const antes=isTall;ancho=w;alto=h;isTall=w/h<1.03;
    const escala=Math.min(Math.max(1,devicePixelRatio),Math.sqrt(presupuesto[nivel]/w/h));
    renderer.setPixelRatio(1);renderer.setSize(Math.round(w*escala),Math.round(h*escala),false);
    camera.aspect=w/h;const c=$('stage');target.setSize(c.width,c.height);fx.uniforms.px.value.set(1/c.width,1/c.height);
    if(antes!==isTall&&pose.length&&!move)pose=[0,...actual()];
    pendiente=true;
  }
  let actual=vista.afuera;
  function dibujar(){
    if(!pose.length)return;
    const t=reduced?0:animTime,k=move?0:1;
    par[0]+=(puntero[0]-par[0])*.07;par[1]+=(puntero[1]-par[1])*.07;
    const dx=(pose[4]-pose[1]),dz=(pose[6]-pose[3]),l=Math.hypot(dx,dz)||1,amp=reduced?0:.045*Math.min(1,l/5);
    camera.position.set(pose[1]-dz/l*par[0]*amp*3,pose[2]+(reduced?0:.008*sin(t*1.6))-par[1]*amp*1.6,pose[3]+dx/l*par[0]*amp*3);
    camera.lookAt(pose[4],pose[5],pose[6]);camera.fov=pose[7];
    camera.setViewOffset(ancho,alto,corrimiento*ancho,bajada*alto,ancho,alto);camera.updateProjectionMatrix();
    aplicarLuz();
    if(pulso>.01){const p=1+pulso*.55*(reduced?1:.5+.5*sin(t*7));bright.color.multiplyScalar(p);title.color.multiplyScalar(1+pulso*.5*(reduced?1:.5+.5*sin(t*7)))}
    enfocar();animExterior(t);animInterior(t);
    renderer.setRenderTarget(target);renderer.render(scene,camera);renderer.setRenderTarget(null);renderer.render(post,flat);
    colocar();
  }
  const p3=new T.Vector3();
  // Las chapas que se pisan se escalonan: la del escritorio de atrás sube y estira su hilo.
  function colocar(){
    const cajas=anclas.map((el,i)=>{
      // La de Automotores va al costado de su monitor: arriba taparía la pantalla de la pared.
      const q=i===3?local(PUESTOS[i],.8,1.0,-.1):local(PUESTOS[i],0,1.55,-.2);p3.set(...q).project(camera);
      const b=el.firstChild;return {el,b,x:(p3.x*.5+.5)*ancho,y:(-p3.y*.5+.5)*alto,w:b.offsetWidth/2+5,h:b.offsetHeight+7};
    }).sort((a,b)=>b.y-a.y);
    cajas.forEach((c,k)=>{const y0=c.y;
      for(let v=0;v<3;v++)for(const o of cajas.slice(0,k))if(Math.abs(c.x-o.x)<c.w+o.w&&c.y>o.y-o.h&&c.y-c.h<o.y)c.y=o.y-o.h;
      c.el.style.transform=`translate(${c.x.toFixed(1)}px,${c.y.toFixed(1)}px)`;c.b.style.setProperty('--hilo',(16+y0-c.y).toFixed(0)+'px');
    });
  }
  const suave=u=>u*u*u*(u*(6*u-15)+10);
  function ir(fn,ms=1500){
    actual=fn;const a=[0,...fn()];
    if(reduced||!pose.length){pose=a;move=null;pendiente=true;return Promise.resolve()}
    return new Promise(ok=>{move?.ok?.();move={de:pose.slice(),a,t0:performance.now(),ms,ok}});
  }
  function calidad(now){
    if(!medir){medir=now;marcas=0;return}
    marcas++;if(now-medir<2300)return;
    const fps=1000*marcas/(now-medir);medir=now;marcas=0;const antes=nivel;
    if(fps<17&&nivel>0){nivel--;rapidas=0}else if(fps>27&&nivel<3&&!lentos&&++rapidas>=3){nivel++;rapidas=0}
    if(nivel<antes)lentos=1;
    if(nivel!==antes){mirror.visible=nivel>0;resize()}
  }
  // Dos medidas seguidas por debajo de 5 cuadros por segundo, o una por debajo de 1: el equipo no da. Cuenta también
  // durante la entrada, salvo los tres primeros cuadros, que preparan los materiales.
  function vigilar(now){
    if(primeros<3){primeros++;return}
    if(!desdeT||now-desdeT>30000){desdeT=now;dibujos=0;return}
    dibujos++;if(now-desdeT<2500)return;
    const fps=dibujos*1000/(now-desdeT);malas=fps<1?2:fps<5?malas+1:0;desdeT=now;dibujos=0;
    if(malas>1)alTrabarse?.();
  }
  let cuadro=()=>{};
  function ciclo(now){
    requestAnimationFrame(ciclo);
    const dt=Math.min(.12,(now-last)/1000);last=now;
    if(document.hidden||(!activo&&!pendiente)){medir=desdeT=0;return} // en reposo, un dato nuevo se dibuja una vez
    const acerca=(v,h,q)=>Math.abs(h-v)<.0006?h:v+(h-v)*Math.min(1,dt*q);
    const quieta=!move&&luz===luzHasta&&corrimiento===corrHasta&&bajada===bajHasta;
    if(!reduced)animTime+=dt;
    luz=reduced?luzHasta:luz<luzHasta?Math.min(luzHasta,luz+dt/2.6):Math.max(luzHasta,luz-dt/.9);
    corrimiento=reduced?corrHasta:acerca(corrimiento,corrHasta,4);bajada=reduced?bajHasta:acerca(bajada,bajHasta,4);
    pulso=acerca(pulso,pulsoHasta,6);
    if(move){const u=Math.min(1,(now-move.t0)/move.ms),e=suave(u);pose=move.de.map((v,i)=>v+(move.a[i]-v)*e);
      pose[2]+=.16*sin(PI*e);if(u===1){const ok=move.ok;move=null;ok()}}
    // En reposo, 30 cuadros por segundo alcanzan; en viaje, todos los que dé el equipo.
    if(quieta&&!pendiente&&(reduced||now-ultima<31))return;
    if(quieta&&!reduced)calidad(now);
    if(!reduced)vigilar(now);
    ultima=now;pendiente=false;cuadro(animTime);dibujar();
  }
  addEventListener('resize',resize);
  // Con la pestaña tapada no hay cuadros: ese hueco no es lentitud.
  addEventListener('visibilitychange',()=>{medir=desdeT=malas=0});
  addEventListener('pointermove',e=>{if(e.pointerType==='mouse')puntero=[e.clientX/innerWidth*2-1,e.clientY/innerHeight*2-1]},{passive:true});
  const sala={
    vista,ir,anclas,resize,ponerHora,
    luz(v,ya){luzHasta=v;if(ya)luz=v;pendiente=true},
    correr(x,y=0){corrHasta=x;bajHasta=y;pendiente=true},
    pensar(v){pulsoHasta=v?1:0;pendiente=true},
    cadaCuadro(f){cuadro=f},
    siSeTraba(f){alTrabarse=f},
    repintar(){pendiente=true},
    pausar(v){activo=!v;last=performance.now();medir=desdeT=0},
    quieto(v){reduced=v;if(move){pose=move.a;move.ok();move=null}pendiente=true},
    foto(){const c=document.createElement('canvas');c.width=96;c.height=54;const g=c.getContext('2d');g.drawImage($('stage'),0,0,96,54);return c.toDataURL('image/jpeg',.8)},
    prueba(){return {nivel,pose:pose.slice(),luz,move:!!move,llamadas:renderer.info.render.calls}}
  };
  resize();pose=[0,...vista.afuera()];requestAnimationFrame(ciclo);
  return sala;
};
