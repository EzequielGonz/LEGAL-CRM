import { gsap } from 'gsap';
import { dibujar, placas } from './estudio.js';

if(!window.placasRelieve) window.crearPlacas=placas;
else instalar(window.placasRelieve);

function instalar(imagenes){
  const contenido=document.getElementById('cont');
  const botonSala=document.createElement('button');
  botonSala.id='ver-sala';
  botonSala.type='button';
  botonSala.textContent='Sala 3D';
  botonSala.setAttribute('aria-haspopup','dialog');
  document.querySelector('#pasos').before(botonSala);
  const sala=document.createElement('dialog');
  sala.className='sala-local';
  sala.setAttribute('aria-label','Sala 3D de prueba');
  sala.innerHTML='<div><span>Ensayo independiente · Datos ficticios</span><button>Volver</button></div>';
  document.body.append(sala);
  const abrirSala=()=>{
    if(sala.open) return;
    const interior=document.createElement('iframe');
    interior.title='Sala de prueba';
    interior.sandbox='allow-scripts';
    interior.srcdoc=window.salaLocal;
    sala.append(interior);
    sala.showModal();
  };
  botonSala.onclick=abrirSala;
  sala.querySelector('button').onclick=()=>sala.close();
  sala.onclose=()=>sala.querySelector('iframe')?.remove();
  contenido.addEventListener('click',ev=>{
    const boton=ev.target.closest('.m-lat nav [data-no]');
    if(boton?.textContent.trim()!=='Oficina') return;
    ev.preventDefault();
    ev.stopPropagation();
    abrirSala();
  },true);
  const reducido=matchMedia('(prefers-reduced-motion: reduce)');
  const dialogo=document.createElement('dialog');
  dialogo.className='visor';
  dialogo.setAttribute('aria-labelledby','tituloMesa');
  dialogo.innerHTML='<div class="vh"><h2 id="tituloMesa"></h2><button class="cerrar" autofocus aria-label="Cerrar vista">×</button></div>'+
    '<div class="visor-fondo"><img alt="" draggable="false"><canvas width="990" height="550" hidden></canvas></div>'+
    '<div class="giros"><button data-giro="-1">Girar a la izquierda</button><button data-giro="0">Centrar</button><button data-giro="1">Girar a la derecha</button></div>'+
    '<p class="compatible" hidden>Vista fija disponible en este equipo.</p><div class="atajos"></div>';
  document.body.append(dialogo);
  const canvas=dialogo.querySelector('canvas');
  const marco=dialogo.querySelector('.visor-fondo');
  const imagen=marco.querySelector('img');
  let mundo, angulo, alto, cuadro=0, agarre=null;
  function presentar(){
    cuadro=0;
    if(!dialogo.open || document.hidden) return;
    try{
      const render=dibujar(mundo.dataset.id,angulo,alto);
      if(!render) throw Error('sin contexto');
      const ctx=canvas.getContext('2d');
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(render,0,0);
      canvas.hidden=false;
      imagen.hidden=true;
    }catch{
      imagen.hidden=false;
      canvas.hidden=true;
      dialogo.querySelector('.giros').hidden=true;
      dialogo.querySelector('.compatible').hidden=false;
    }
  }
  function actualizar(){ if(!cuadro) cuadro=requestAnimationFrame(presentar); }
  dialogo.querySelector('.cerrar').onclick=()=>dialogo.close();
  dialogo.addEventListener('close',()=>{
    cancelAnimationFrame(cuadro);
    cuadro=0;
    agarre=null;
    mundo=null;
  });
  dialogo.addEventListener('click',ev=>{
    const t=ev.target.closest('[data-giro]');
    if(!t) return;
    const paso=+t.dataset.giro;
    angulo=paso ? angulo+paso*0.38 : 0;
    if(!paso) alto=0;
    actualizar();
  });
  marco.onpointerdown=ev=>{
    if(canvas.hidden) return;
    agarre={ x:ev.clientX,y:ev.clientY,angulo,alto,id:ev.pointerId };
    marco.setPointerCapture(ev.pointerId);
  };
  marco.onpointermove=ev=>{
    if(agarre?.id!==ev.pointerId) return;
    angulo=agarre.angulo+(ev.clientX-agarre.x)*0.013;
    alto=Math.max(-2,Math.min(3,agarre.alto+(ev.clientY-agarre.y)*0.018));
    actualizar();
  };
  marco.onlostpointercapture=()=>{agarre=null};
  document.addEventListener('visibilitychange',()=>{if(!document.hidden && dialogo.open) actualizar()});
  // Atajos al control existente. No replicar ni guardar el estado de una tarea.
  function abrir(m){
    mundo=m;
    angulo=0; alto=0;
    dialogo.dataset.id=m.dataset.id;
    imagen.src=imagenes[m.dataset.id];
    imagen.hidden=false;
    canvas.hidden=true;
    dialogo.querySelector('.giros').hidden=false;
    dialogo.querySelector('.compatible').hidden=true;
    dialogo.querySelector('h2').textContent=m.querySelector('.rot span:not(.solo-cel)').textContent;
    const acciones=dialogo.querySelector('.atajos');
    acciones.replaceChildren();
    const ir=(nombre,accion)=>{
      const b=document.createElement('button');
      b.textContent=nombre;
      b.onclick=()=>{dialogo.close();accion()};
      acciones.append(b);
    };
    const siguiente=m.querySelector('.sigue [data-ir=siguiente]');
    if(siguiente) ir(m.querySelector('.sigue h2').textContent,()=>siguiente.click());
    const decision=m.querySelector('.dec:not(.listo) button');
    if(decision) ir('Revisar decisiones',()=>decision.focus());
    dialogo.showModal();
    actualizar();
  }
  contenido.addEventListener('click',ev=>{
    const escena=ev.target.closest('.escena,.esc-linea');
    if(!escena || !escena.closest('.con-relieve')) return;
    ev.preventDefault();
    ev.stopPropagation();
    abrir(escena.closest('.mundo'));
  },true);

  function animar(m){
    if(reducido.matches || document.hidden || m.hasAttribute('inert')) return;
    const anim=(selector,vars)=>{
      const elementos=m.querySelectorAll(selector);
      if(elementos.length) gsap.from(elementos,{overwrite:'auto',ease:'power3.out',clearProps:'transform,opacity',...vars});
    };
    if(m.dataset.exp==='inm'){
      anim('.objeto',{x:18,rotationY:-14,scale:.96,duration:.58});
      anim('.hoy .lista-c,.graf,.glo',{y:9,opacity:.65,duration:.31,stagger:.04});
    }
    anim('.ch-ok,.listo .par,.ch-cab',{y:4,duration:.19});
  }
  function vestir(m){
    const id=m.dataset.id;
    if(!imagenes[id]) return;
    m.classList.add('con-relieve');
    const escena=m.querySelector('.escena');
    if(escena && !escena.querySelector('.objeto')){
      const objeto=new Image();
      objeto.className='objeto'; objeto.alt=''; objeto.draggable=false;
      objeto.src=imagenes[id];
      escena.append(objeto);
      for(const a of m.querySelectorAll('.escena,.esc-linea')){
        a.setAttribute('aria-haspopup','dialog');
        a.title='Abrir la mesa en 3D';
      }
      const marca=document.createElement('span');
      marca.className='girar'; marca.textContent='Ver en 3D';
      escena.append(marca);
      const chico=objeto.cloneNode();
      chico.className='objeto-chico';
      m.querySelector('.sigue').append(chico);
    }
    animar(m);
  }
  function revisar(){
    const mundos=contenido.querySelectorAll('.mundo');
    document.body.dataset.negocio=mundos.length===1?mundos[0].dataset.id:'';
    mundos.forEach(m=>{
      const cuerpo=m.querySelector('.m-cuerpo');
      if(!cuerpo || cuerpo.dataset.listo===m.dataset.exp) return;
      cuerpo.dataset.listo=m.dataset.exp;
      vestir(m);
    });
  }
  new MutationObserver(revisar).observe(contenido,{childList:true,subtree:true,attributes:true,attributeFilter:['data-exp']});
  revisar();
  let anterior=null;
  function centrar(){
    if(!anterior) return;
    anterior.style.removeProperty('--x');
    anterior.style.removeProperty('--y');
    anterior=null;
  }
  contenido.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse' || reducido.matches || document.hidden) return;
    const mesa=e.target.closest('.con-relieve[data-exp=inm] .izq');
    if(anterior!==mesa) centrar();
    if(!mesa) return;
    const zona=mesa.querySelector('.escena').getBoundingClientRect();
    if(e.clientY>zona.bottom) return centrar();
    anterior=mesa;
    mesa.style.setProperty('--x',((e.clientX-zona.left)/zona.width-.5).toFixed(3));
    mesa.style.setProperty('--y',((e.clientY-zona.top)/zona.height-.5).toFixed(3));
  },{passive:true});
  contenido.addEventListener('pointerleave',centrar);
  reducido.addEventListener('change',()=>{
    centrar();
    if(reducido.matches) gsap.getTweensOf(contenido.querySelectorAll('*')).forEach(t=>t.progress(1));
  });
  window.addEventListener('hashchange',()=>{if(dialogo.open)dialogo.close()});
  document.fonts.ready.then(()=>window.dispatchEvent(new Event('resize')));
}
