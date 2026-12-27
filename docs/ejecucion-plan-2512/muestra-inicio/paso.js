// El «atrás» del navegador o del teléfono vuelve un paso adentro de la página, no la cierra.
// Paso.abrir(cerrar): se abrió algo y así se cierra. Paso.volver(): un paso atrás. Paso.hasta(n): vuelve a n pasos abiertos.
window.Paso=(()=>{
 const pila=[];let historia=true;
 const bajar=n=>{while(pila.length>n)pila.pop()()};
 try{history.replaceState({paso:0},'')}catch{historia=false}
 addEventListener('popstate',e=>bajar(e.state?.paso||0));
 return{
  abrir(cerrar){pila.push(cerrar);if(historia)try{history.pushState({paso:pila.length},'')}catch{historia=false}return pila.length},
  volver(){this.hasta(pila.length-1)},
  hasta(n){n=Math.max(0,n);const d=pila.length-n;if(d<1)return;if(historia)history.go(-d);else bajar(n)},
  get cuantos(){return pila.length}};
})();
