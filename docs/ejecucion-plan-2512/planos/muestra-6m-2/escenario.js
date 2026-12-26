// La sala vista desde adentro de un negocio: la pared y los monitores muestran solo lo de ese negocio (rubros separados).
window.Escenario=(()=>{
 const lienzo=m=>m.map.image;
 function apagar(m){const c=lienzo(m),g=c.getContext('2d');g.setTransform(1,0,0,1,0,0);const l=g.createLinearGradient(0,0,c.width,c.height);l.addColorStop(0,'#14181b');l.addColorStop(1,'#07090a');g.fillStyle=l;g.fillRect(0,0,c.width,c.height);m.map.needsUpdate=true}
 // Pantalla de marca, sin cifras: para la foto, que no se puede actualizar.
 function marca(m,i){const n=DATOS.negocios[i],c=lienzo(m),g=c.getContext('2d'),w=c.width,h=c.height;g.setTransform(1,0,0,1,0,0);const l=g.createLinearGradient(0,0,w,h);l.addColorStop(0,n.fondo);l.addColorStop(1,'#0c0f12');g.fillStyle=l;g.fillRect(0,0,w,h);
  g.strokeStyle=n.tinta;g.lineWidth=6;g.strokeRect(34,34,w-68,h-68);const s=h*.42;g.drawImage(LOGOS_IMG[i],w/2-s/2,h*.14,s,s);g.fillStyle='#f6ead6';g.textAlign='center';g.font='700 92px "Inter Tight",sans-serif';g.fillText(n.corto,w/2,h*.76);g.fillStyle=n.tinta;g.fillRect(w/2-130,h*.83,260,8);m.map.needsUpdate=true}
 return{
  de(i,foto){const n=DATOS.negocios[i];
   for(let k=0;k<4;k++)if(k===i)foto?marca(charts[k+1],k):Puesto.dibujar(k,true);else apagar(charts[k+1]);
   // La pared queda apagada: detrás del título solo distraería, y nunca muestra otros negocios.
   Pared.apagada();apagar(charts[0])}}})();
